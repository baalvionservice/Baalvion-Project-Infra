import { getDb } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff, can } from "@/lib/server/staff";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const a = await requireStaff(req, "requests.read"); if (a instanceof Response) return a;
  const db = getDb();
  const quotes = (db.prepare("SELECT * FROM quotes ORDER BY created_at DESC LIMIT 300").all() as { legs: string }[]).map(q => ({ ...q, legs: JSON.parse(q.legs) }));
  const notes = db.prepare("SELECT id, quote_id, created_at, author, body FROM notes ORDER BY created_at DESC LIMIT 2000").all();
  const pax = db.prepare("SELECT quote_id, COUNT(*) AS n FROM passengers GROUP BY quote_id").all();
  const msgs = db.prepare("SELECT quote_id, COUNT(*) AS n, (SELECT side FROM messages m2 WHERE m2.quote_id = m.quote_id ORDER BY created_at DESC, rowid DESC LIMIT 1) AS last_side FROM messages m GROUP BY quote_id").all();
  return json({ notes, passengerCounts: pax, messageStats: msgs, quotes, offers: db.prepare("SELECT * FROM offers ORDER BY created_at DESC LIMIT 600").all(), payments: can(a.role, "payments.read") ? db.prepare("SELECT * FROM payments ORDER BY created_at DESC LIMIT 600").all() : [] });
}
