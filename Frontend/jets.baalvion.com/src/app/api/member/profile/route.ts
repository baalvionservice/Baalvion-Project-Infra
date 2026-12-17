import { getDb, logEvent } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
export const runtime = "nodejs";
const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
export async function PATCH(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const b = await req.json().catch(() => ({}));
  getDb().prepare("UPDATE members SET name = ?, phone = ?, company = ? WHERE id = ?").run(t(b.name, 100) || a.m.name, t(b.phone, 30) || a.m.phone, t(b.company, 120) || null, a.s.id);
  logEvent(a.s.email, "member.profile", "member", a.s.id);
  return json({ ok: true });
}
