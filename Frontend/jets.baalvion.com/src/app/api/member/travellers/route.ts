import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { cleanPassenger, maskPassport } from "@/lib/server/passengers";
export const runtime = "nodejs";
// The client's saved travellers: entered once, reused on every trip. Passport numbers are masked on screen.
export async function GET(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const rows = getDb().prepare("SELECT id, full_name, nationality, dob, passport_no, passport_expiry FROM travellers WHERE member_id = ? ORDER BY created_at").all(a.s.id) as { passport_no: string }[];
  return json({ travellers: rows.map(r => ({ ...r, passport_no: maskPassport(r.passport_no) })) });
}
export async function POST(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const p = cleanPassenger(await req.json().catch(() => ({}))); if (typeof p === "string") return json({ error: p }, 400);
  const db = getDb();
  if ((db.prepare("SELECT COUNT(*) c FROM travellers WHERE member_id = ?").get(a.s.id) as { c: number }).c >= 50) return json({ error: "You have saved the most travellers we allow." }, 400);
  if (db.prepare("SELECT 1 FROM travellers WHERE member_id = ? AND passport_no = ?").get(a.s.id, p.passport_no)) return json({ error: "That passport is already saved." }, 409);
  const id = newId("JT");
  db.prepare("INSERT INTO travellers (id, member_id, created_at, full_name, nationality, dob, passport_no, passport_expiry) VALUES (?,?,?,?,?,?,?,?)").run(id, a.s.id, now(), p.full_name, p.nationality, p.dob, p.passport_no, p.passport_expiry);
  logEvent(a.s.email, "traveller.saved", "member", a.s.id);
  return json({ ok: true, id });
}
export async function DELETE(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const id = new URL(req.url).searchParams.get("id") || "";
  const r = getDb().prepare("DELETE FROM travellers WHERE id = ? AND member_id = ?").run(id, a.s.id);
  if (!r.changes) return json({ error: "Not found." }, 404);
  logEvent(a.s.email, "traveller.removed", "member", a.s.id);
  return json({ ok: true });
}
