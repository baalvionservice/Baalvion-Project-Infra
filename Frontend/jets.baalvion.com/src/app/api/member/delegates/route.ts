import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { sendMail } from "@/lib/server/mail";
import { SITE_URL } from "@/lib/site";
export const runtime = "nodejs";
// People the client has given access to, and the accounts others have shared with them.
export async function GET(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const db = getDb();
  return json({
    given: db.prepare("SELECT id, email, access, created_at FROM delegates WHERE owner_id = ? ORDER BY created_at").all(a.s.id),
    sharedWithMe: db.prepare("SELECT d.access, m.id AS owner_id, COALESCE(m.name, m.email) AS owner_name FROM delegates d JOIN members m ON m.id = d.owner_id WHERE lower(d.email) = lower(?) AND m.status != 'suspended'").all(a.s.email),
  });
}
export async function POST(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  if (a.m.status !== "active") return json({ error: "Your membership is still under review." }, 403);
  const b = await req.json().catch(() => ({})); const email = String(b.email ?? "").trim().toLowerCase().slice(0, 120); const access = b.access === "manage" ? "manage" : "view";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
  if (email === a.s.email) return json({ error: "That is your own email address." }, 400);
  const db = getDb();
  if ((db.prepare("SELECT COUNT(*) c FROM delegates WHERE owner_id = ?").get(a.s.id) as { c: number }).c >= 5 && !db.prepare("SELECT 1 FROM delegates WHERE owner_id = ? AND email = ?").get(a.s.id, email)) return json({ error: "You can give access to up to 5 people." }, 400);
  db.prepare("INSERT INTO delegates (id, owner_id, email, access, created_at) VALUES (?,?,?,?,?) ON CONFLICT(owner_id, email) DO UPDATE SET access = excluded.access").run(newId("JD"), a.s.id, email, access, now());
  logEvent(a.s.email, "delegate.added", "member", a.s.id, `${access}`);
  const emailed = await sendMail(email, `${a.s.name || a.s.email} gave you access on Baalvion Jets`, `${a.s.name || a.s.email} has given you ${access === "manage" ? "access to view their flight requests and message their broker" : "view-only access to their flight requests"} on Baalvion Jets.\n\nSign in with this email address to see it:\n${SITE_URL}/dashboard\n\nIf you were not expecting this, you can ignore this message.\n\nBaalvion Jets`);
  return json({ ok: true, emailed });
}
export async function DELETE(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const id = new URL(req.url).searchParams.get("id") || "";
  const r = getDb().prepare("DELETE FROM delegates WHERE id = ? AND owner_id = ?").run(id, a.s.id);
  if (!r.changes) return json({ error: "Not found." }, 404);
  logEvent(a.s.email, "delegate.removed", "member", a.s.id);
  return json({ ok: true });
}
