import { getDb, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff, ROLES } from "@/lib/server/staff";
export const runtime = "nodejs";
// Change a role, or switch a person off and on. Switching off takes effect on their very next request.
export async function PATCH(req: Request, { params }: { params: Promise<{ email: string }> }) {
  const a = await requireStaff(req, "team.manage"); if (a instanceof Response) return a;
  const email = decodeURIComponent((await params).email).toLowerCase(); const b = await req.json().catch(() => ({}));
  const db = getDb(); if (!db.prepare("SELECT 1 FROM staff WHERE email = ?").get(email)) return json({ error: "Not found." }, 404);
  if (b.role !== undefined) {
    if (!(ROLES as readonly string[]).includes(String(b.role))) return json({ error: "Bad role." }, 400);
    db.prepare("UPDATE staff SET role = ? WHERE email = ?").run(String(b.role), email); logEvent(a.s.email, "team.role", "staff", email, String(b.role));
  }
  if (b.active !== undefined) { db.prepare("UPDATE staff SET active = ? WHERE email = ?").run(b.active ? 1 : 0, email); logEvent(a.s.email, b.active ? "team.on" : "team.off", "staff", email); }
  return json({ ok: true });
}
