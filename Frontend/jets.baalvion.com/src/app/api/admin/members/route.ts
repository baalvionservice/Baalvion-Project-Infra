import { getDb } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const a = await requireStaff(req, "members.manage"); if (a instanceof Response) return a;
  return json({ members: getDb().prepare("SELECT m.*, (SELECT COUNT(*) FROM quotes q WHERE q.member_id = m.id OR q.email = m.email) AS requests FROM members m ORDER BY created_at DESC LIMIT 500").all() });
}
