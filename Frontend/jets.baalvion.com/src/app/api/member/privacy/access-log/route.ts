import { getDb } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { myQuoteIds, marks } from "@/lib/server/mine";
export const runtime = "nodejs";
// When our team opened this client's passenger details. Staff names are not shown.
export async function GET(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const ids = myQuoteIds(a.s);
  const views = ids.length ? getDb().prepare(`SELECT ts, entity_id AS request FROM events WHERE action = 'passengers.viewed' AND entity_id IN (${marks(ids.length)}) ORDER BY id DESC LIMIT 100`).all(...ids) : [];
  const visits = getDb().prepare("SELECT ts, detail FROM events WHERE actor = ? AND action = 'member.visit' ORDER BY id DESC LIMIT 10").all(a.s.email);
  return json({ views, visits });
}
