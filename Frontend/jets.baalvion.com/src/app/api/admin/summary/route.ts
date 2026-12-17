import { getDb } from "@/lib/server/db";
import { requireAdmin, json } from "@/lib/server/auth";
import { paymentsLive } from "@/lib/server/payments";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const db = getDb();
  const rows = (sql: string, ...p: (string | number)[]) => db.prepare(sql).all(...p);
  const since = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
  const count = (sql: string, ...p: (string | number)[]) => (db.prepare(sql).get(...p) as { c: number }).c;
  return json({
    members: rows("SELECT status, COUNT(*) AS n FROM members GROUP BY status"),
    membersNew7: count("SELECT COUNT(*) c FROM members WHERE created_at > ?", since(7)),
    quotes: rows("SELECT status, COUNT(*) AS n FROM quotes GROUP BY status"),
    quotesNew7: count("SELECT COUNT(*) c FROM quotes WHERE created_at > ?", since(7)),
    series: rows("SELECT substr(created_at,1,10) AS day, COUNT(*) AS n FROM quotes WHERE created_at > ? GROUP BY day ORDER BY day", since(14)),
    offers: rows("SELECT status, COUNT(*) AS n FROM offers GROUP BY status"),
    payments: rows("SELECT status, currency, COUNT(*) AS n, SUM(amount_minor) AS minor FROM payments GROUP BY status, currency"),
    emptyLegs: count("SELECT COUNT(*) c FROM empty_legs WHERE status = 'active'"),
    operatorLeads: rows("SELECT * FROM operator_leads ORDER BY created_at DESC LIMIT 20"),
    events: rows("SELECT * FROM events ORDER BY id DESC LIMIT 40"),
    config: { paymentsLive: paymentsLive(), smtp: !!process.env.SMTP_HOST, gateway: !!process.env.INTERNAL_SERVICE_SECRET },
    you: a.s.email,
  });
}
