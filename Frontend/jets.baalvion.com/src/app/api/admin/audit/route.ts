import { getDb, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
export const runtime = "nodejs";
// The activity log with filters, and a CSV download. Owners only. Exporting is itself logged.
const csvCell = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export async function GET(req: Request) {
  const a = await requireStaff(req, "audit.read"); if (a instanceof Response) return a;
  const u = new URL(req.url); const q = (k: string) => (u.searchParams.get(k) || "").trim().slice(0, 120);
  const where: string[] = [], args: (string | number)[] = [];
  if (q("actor")) { where.push("actor LIKE ?"); args.push(`%${q("actor")}%`); }
  if (q("action")) { where.push("action LIKE ?"); args.push(`%${q("action")}%`); }
  if (q("ref")) { where.push("(entity_id LIKE ? OR detail LIKE ?)"); args.push(`%${q("ref")}%`, `%${q("ref")}%`); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(q("from"))) { where.push("ts >= ?"); args.push(q("from")); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(q("to"))) { where.push("ts < ?"); args.push(new Date(Date.parse(q("to")) + 864e5).toISOString().slice(0, 10)); }
  const csv = u.searchParams.get("format") === "csv";
  const limit = csv ? 20000 : Math.min(Number(u.searchParams.get("limit")) || 200, 1000);
  const rows = getDb().prepare(`SELECT id, ts, actor, action, entity, entity_id, detail FROM events ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY id DESC LIMIT ${limit}`).all(...args) as Record<string, unknown>[];
  if (!csv) return json({ events: rows });
  logEvent(a.s.email, "audit.exported", "events", undefined, `${rows.length} rows`);
  const head = "id,time,who,action,entity,reference,detail\n";
  const body = rows.map(r => [r.id, r.ts, r.actor, r.action, r.entity, r.entity_id, r.detail].map(csvCell).join(",")).join("\n");
  return new Response(head + body + "\n", { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="jets-activity-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}
