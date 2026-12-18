import { getDb, now, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
import { sendClientMail } from "@/lib/server/prefs";
import { SITE_URL } from "@/lib/site";
export const runtime = "nodejs";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "requests.read"); if (a instanceof Response) return a;
  const { id } = await params; const db = getDb();
  return json({ items: db.prepare("SELECT id, created_at, category, detail, status, reply FROM concierge WHERE quote_id = ? ORDER BY created_at DESC").all(id), feedback: db.prepare("SELECT rating, comment, created_at FROM feedback WHERE quote_id = ?").get(id) ?? null });
}
// Confirm, complete or decline a client's extra, with a short reply. The client is emailed (unless they switched messages off).
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "requests.write"); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({})); const db = getDb();
  if (!["requested", "confirmed", "done", "declined"].includes(b.status)) return json({ error: "Bad status." }, 400);
  const reply = String(b.reply ?? "").trim().slice(0, 500) || null;
  const item = db.prepare("SELECT c.id FROM concierge c WHERE c.id = ? AND c.quote_id = ?").get(String(b.itemId ?? ""), id);
  if (!item) return json({ error: "Not found." }, 404);
  db.prepare("UPDATE concierge SET status = ?, reply = ?, updated_at = ? WHERE id = ?").run(b.status, reply, now(), String(b.itemId));
  logEvent(a.s.email, `concierge.${b.status}`, "quote", id);
  const q = db.prepare("SELECT email, name FROM quotes WHERE id = ?").get(id) as { email: string; name: string } | undefined;
  if (q?.email && b.status !== "requested") await sendClientMail(q.email, "messages", `Update on your trip extra for request ${id}`, `Hello ${q.name},\n\nThere is an update on the extra you asked for on request ${id}. Sign in to read it:\n${SITE_URL}/dashboard#requests/${id}\n\nBaalvion Jets`);
  return json({ ok: true });
}
