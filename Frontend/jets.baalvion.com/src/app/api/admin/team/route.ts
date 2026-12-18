import { getDb, now, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff, ROLES } from "@/lib/server/staff";
export const runtime = "nodejs";
const owners = () => (process.env.JETS_ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
// Team management is for owners only.
export async function GET(req: Request) {
  const a = await requireStaff(req, "team.manage"); if (a instanceof Response) return a;
  return json({ staff: getDb().prepare("SELECT email, role, active, created_at, added_by FROM staff ORDER BY email").all(), owners: owners(), roles: ROLES });
}
export async function POST(req: Request) {
  const a = await requireStaff(req, "team.manage"); if (a instanceof Response) return a;
  const b = await req.json().catch(() => ({})); const email = String(b.email ?? "").trim().toLowerCase().slice(0, 120), role = String(b.role ?? "");
  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
  if (!(ROLES as readonly string[]).includes(role)) return json({ error: "Choose a role: sales, finance or operations." }, 400);
  if (owners().includes(email)) return json({ error: "That person is already an owner and can do everything." }, 409);
  getDb().prepare("INSERT INTO staff (email, role, active, created_at, added_by) VALUES (?,?,1,?,?) ON CONFLICT(email) DO UPDATE SET role = excluded.role, active = 1").run(email, role, now(), a.s.email);
  logEvent(a.s.email, "team.set", "staff", email, role);
  return json({ ok: true });
}
