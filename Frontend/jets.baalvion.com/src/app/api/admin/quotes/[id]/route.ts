import { getDb, now, logEvent } from "@/lib/server/db";
import { requireAdmin, json } from "@/lib/server/auth";
export const runtime = "nodejs";
const STATUSES = ["new", "in_progress", "offered", "accepted", "paid", "completed", "cancelled", "lost"];
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({}));
  const db = getDb();
  if (!db.prepare("SELECT 1 FROM quotes WHERE id = ?").get(id)) return json({ error: "Not found." }, 404);
  if (b.status !== undefined) { if (!STATUSES.includes(b.status)) return json({ error: "Bad status." }, 400); db.prepare("UPDATE quotes SET status = ?, updated_at = ? WHERE id = ?").run(b.status, now(), id); logEvent(a.s.email, `quote.${b.status}`, "quote", id); }
  if (b.assigned_to !== undefined) { db.prepare("UPDATE quotes SET assigned_to = ?, updated_at = ? WHERE id = ?").run(String(b.assigned_to).slice(0, 100) || null, now(), id); logEvent(a.s.email, "quote.assigned", "quote", id, String(b.assigned_to).slice(0, 100)); }
  return json({ ok: true });
}
