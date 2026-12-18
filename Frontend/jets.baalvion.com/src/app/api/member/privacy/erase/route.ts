import { getDb, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { myQuoteIds, marks } from "@/lib/server/mine";
export const runtime = "nodejs";
// Self-service erasure of passport details: all saved travellers, and passengers on trips that are finished or closed.
// Trips still in progress keep their passengers (the operator needs them); payment and booking records are kept for tax and legal reasons.
export async function POST(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const db = getDb(); const ids = myQuoteIds(a.s);
  const saved = db.prepare("DELETE FROM travellers WHERE member_id = ?").run(a.s.id).changes;
  const closed = ids.length ? (db.prepare(`SELECT id FROM quotes WHERE id IN (${marks(ids.length)}) AND status IN ('completed','cancelled','lost')`).all(...ids) as { id: string }[]).map(r => r.id) : [];
  const pax = closed.length ? db.prepare(`DELETE FROM passengers WHERE quote_id IN (${marks(closed.length)})`).run(...closed).changes : 0;
  logEvent(a.s.email, "privacy.erase", "member", a.s.id, `saved=${saved} passengers=${pax}`);
  return json({ ok: true, savedTravellers: Number(saved), passengers: Number(pax) });
}
