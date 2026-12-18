import { getDb } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { readPrefs } from "@/lib/server/prefs";
import { requireStaff, can } from "@/lib/server/staff";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const a = await requireStaff(req, "requests.read"); if (a instanceof Response) return a;
  const db = getDb();
  const quotes = (db.prepare("SELECT * FROM quotes ORDER BY created_at DESC LIMIT 300").all() as { legs: string }[]).map(q => ({ ...q, legs: JSON.parse(q.legs) }));
  const notes = db.prepare("SELECT id, quote_id, created_at, author, body FROM notes ORDER BY created_at DESC LIMIT 2000").all();
  const pax = db.prepare("SELECT quote_id, COUNT(*) AS n FROM passengers GROUP BY quote_id").all();
  const msgs = db.prepare("SELECT quote_id, COUNT(*) AS n, (SELECT side FROM messages m2 WHERE m2.quote_id = m.quote_id ORDER BY created_at DESC, rowid DESC LIMIT 1) AS last_side FROM messages m GROUP BY quote_id").all();
  // What each client told us about how they like to fly, so the broker can use it.
  const memberTravel: Record<string, unknown> = {};
  for (const m of db.prepare("SELECT id, prefs FROM members WHERE prefs IS NOT NULL").all() as { id: string; prefs: string }[]) { const t = readPrefs(m.prefs).travel; if (t.home_airport || t.aircraft || t.catering || t.notes) memberTravel[m.id] = t; }
  return json({ memberTravel, notes, passengerCounts: pax, messageStats: msgs, quotes, offers: db.prepare("SELECT * FROM offers ORDER BY created_at DESC LIMIT 600").all(), payments: can(a.role, "payments.read") ? db.prepare("SELECT * FROM payments ORDER BY created_at DESC LIMIT 600").all() : [] });
}
