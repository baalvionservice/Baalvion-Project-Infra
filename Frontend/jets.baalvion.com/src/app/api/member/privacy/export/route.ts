import { getDb, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { myQuoteIds, marks } from "@/lib/server/mine";
export const runtime = "nodejs";
// Everything we hold about the signed-in client, as one JSON file they can keep.
export async function GET(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const db = getDb(); const ids = myQuoteIds(a.s); const ph = marks(ids.length);
  const rows = (sql: string, ...p: unknown[]) => db.prepare(sql).all(...(p as never[]));
  const data = {
    exported_at: new Date().toISOString(),
    member: db.prepare("SELECT id, email, name, phone, company, status, created_at, manager_name, manager_email, manager_phone, prefs FROM members WHERE id = ?").get(a.s.id),
    requests: rows(`SELECT * FROM quotes WHERE id IN (${ph})`, ...ids),
    offers: rows(`SELECT * FROM offers WHERE quote_id IN (${ph})`, ...ids),
    payments: rows(`SELECT id, offer_id, quote_id, amount_minor, currency, kind, provider, status, created_at FROM payments WHERE quote_id IN (${ph})`, ...ids),
    messages: rows(`SELECT quote_id, created_at, side, body FROM messages WHERE quote_id IN (${ph})`, ...ids),
    passengers: rows(`SELECT quote_id, full_name, nationality, dob, passport_no, passport_expiry FROM passengers WHERE quote_id IN (${ph})`, ...ids),
    saved_travellers: rows("SELECT full_name, nationality, dob, passport_no, passport_expiry FROM travellers WHERE member_id = ?", a.s.id),
    itineraries: rows(`SELECT quote_id, data, updated_at FROM itineraries WHERE published = 1 AND quote_id IN (${ph})`, ...ids),
  };
  logEvent(a.s.email, "privacy.export", "member", a.s.id);
  return new Response(JSON.stringify(data, null, 2), { headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="baalvion-jets-my-data.json"', "cache-control": "no-store" } });
}
