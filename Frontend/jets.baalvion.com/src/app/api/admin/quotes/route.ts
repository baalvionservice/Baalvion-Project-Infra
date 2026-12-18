import { getDb } from "@/lib/server/db";
import { requireAdmin, json } from "@/lib/server/auth";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const db = getDb();
  const quotes = (db.prepare("SELECT * FROM quotes ORDER BY created_at DESC LIMIT 300").all() as { legs: string }[]).map(q => ({ ...q, legs: JSON.parse(q.legs) }));
  return json({ quotes, offers: db.prepare("SELECT * FROM offers ORDER BY created_at DESC LIMIT 600").all(), payments: db.prepare("SELECT * FROM payments ORDER BY created_at DESC LIMIT 600").all() });
}
