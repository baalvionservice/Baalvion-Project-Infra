import { getDb } from "@/lib/server/db";
import { requireAdmin, json } from "@/lib/server/auth";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  return json({ members: getDb().prepare("SELECT m.*, (SELECT COUNT(*) FROM quotes q WHERE q.member_id = m.id OR q.email = m.email) AS requests FROM members m ORDER BY created_at DESC LIMIT 500").all() });
}
