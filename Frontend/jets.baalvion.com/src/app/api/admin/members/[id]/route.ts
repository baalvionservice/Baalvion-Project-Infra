import { getDb, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
export const runtime = "nodejs";
// Approve a member after checking them, or suspend one.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "members.manage"); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({}));
  if (!["active", "pending", "suspended"].includes(b.status)) return json({ error: "Bad status." }, 400);
  const r = getDb().prepare("UPDATE members SET status = ? WHERE id = ?").run(b.status, id);
  if (!r.changes) return json({ error: "Not found." }, 404);
  logEvent(a.s.email, `member.${b.status}`, "member", id);
  return json({ ok: true });
}
