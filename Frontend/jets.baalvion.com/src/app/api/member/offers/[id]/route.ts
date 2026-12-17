import { getDb, now, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
export const runtime = "nodejs";
// A member accepts or declines an offer made for one of their own requests.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  if (a.m.status !== "active") return json({ error: "Your membership is still being reviewed." }, 403);
  const { id } = await params; const b = await req.json().catch(() => ({}));
  const decision = b.decision === "accept" ? "accepted" : b.decision === "decline" ? "declined" : null;
  if (!decision) return json({ error: "Choose accept or decline." }, 400);
  const db = getDb();
  const o = db.prepare("SELECT o.*, q.member_id, q.email AS qemail FROM offers o JOIN quotes q ON q.id = o.quote_id WHERE o.id = ?").get(id) as { id: string; quote_id: string; status: string; member_id: string | null; qemail: string; valid_until: string | null } | undefined;
  if (!o || (o.member_id !== a.s.id && o.qemail !== a.s.email)) return json({ error: "Offer not found." }, 404);
  if (o.status !== "sent") return json({ error: "This offer can no longer be changed." }, 409);
  if (decision === "accepted" && o.valid_until && o.valid_until < now().slice(0, 10)) return json({ error: "This offer has expired. Ask your broker to refresh it." }, 409);
  db.prepare("UPDATE offers SET status = ? WHERE id = ?").run(decision, id);
  db.prepare("UPDATE quotes SET status = ?, updated_at = ?, member_id = COALESCE(member_id, ?) WHERE id = ?").run(decision === "accepted" ? "accepted" : "offered", now(), a.s.id, o.quote_id);
  logEvent(a.s.email, `offer.${decision}`, "offer", id);
  return json({ ok: true, status: decision });
}
