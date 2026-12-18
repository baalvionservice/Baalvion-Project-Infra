import { getDb } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff, can, capsOf } from "@/lib/server/staff";
import { paymentsLive } from "@/lib/server/payments";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const a = await requireStaff(req, "requests.read"); if (a instanceof Response) return a;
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
    payments: can(a.role, "payments.read") ? rows("SELECT status, currency, COUNT(*) AS n, SUM(amount_minor) AS minor FROM payments GROUP BY status, currency") : [],
    emptyLegs: count("SELECT COUNT(*) c FROM empty_legs WHERE status = 'active'"),
    operatorLeads: rows("SELECT * FROM operator_leads ORDER BY created_at DESC LIMIT 20"),
    events: can(a.role, "audit.read") ? rows("SELECT * FROM events ORDER BY id DESC LIMIT 40") : [],
    config: { paymentsLive: paymentsLive(), smtp: !!process.env.SMTP_HOST, gateway: !!process.env.INTERNAL_SERVICE_SECRET },
    followUpsDue: count("SELECT COUNT(*) c FROM quotes WHERE follow_up IS NOT NULL AND follow_up <= ? AND status IN ('new','in_progress','offered')", new Date().toISOString().slice(0, 10)),
    awaitingReply: count("SELECT COUNT(*) c FROM (SELECT quote_id, (SELECT side FROM messages m2 WHERE m2.quote_id = m.quote_id ORDER BY created_at DESC, rowid DESC LIMIT 1) AS last_side FROM messages m GROUP BY quote_id) WHERE last_side = 'client'"),
    operatorExpiries: count("SELECT COUNT(*) c FROM operators WHERE status = 'verified' AND (aoc_expiry <= ? OR insurance_expiry <= ?)", new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10)),
    oldestNewAt: (db.prepare("SELECT MIN(created_at) AS t FROM quotes WHERE status = 'new'").get() as { t: string | null }).t,
    team: Array.from(new Set([...(process.env.JETS_ADMIN_EMAILS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean), a.s.email, ...(rows("SELECT DISTINCT assigned_to AS v FROM quotes WHERE assigned_to IS NOT NULL") as { v: string }[]).map(x => x.v)])),
    you: a.s.email, role: a.role, caps: capsOf(a.role),
  });
}
