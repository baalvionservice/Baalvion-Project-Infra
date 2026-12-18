import { getDb, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
export const runtime = "nodejs";
// Approve a member after checking them, or suspend one.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "members.manage"); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({}));
  const db = getDb();
  if (b.manager) {
    // Assign the broker who looks after this client. Shown to the client on their panel.
    const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n) || null;
    const email = t(b.manager.email, 120), phone = t(b.manager.phone, 30);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "That email address does not look right." }, 400);
    const r = db.prepare("UPDATE members SET manager_name = ?, manager_email = ?, manager_phone = ? WHERE id = ?").run(t(b.manager.name, 100), email, phone, id);
    if (!r.changes) return json({ error: "Not found." }, 404);
    logEvent(a.s.email, "member.manager", "member", id);
    return json({ ok: true });
  }
  if (!["active", "pending", "suspended"].includes(b.status)) return json({ error: "Bad status." }, 400);
  const r = db.prepare("UPDATE members SET status = ? WHERE id = ?").run(b.status, id);
  if (!r.changes) return json({ error: "Not found." }, 404);
  logEvent(a.s.email, `member.${b.status}`, "member", id);
  return json({ ok: true });
}
