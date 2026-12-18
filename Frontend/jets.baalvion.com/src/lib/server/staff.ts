// Who may do what in the admin dashboard.
//  - Owners: super admins of the Baalvion platform and the emails in JETS_ADMIN_EMAILS. They can do everything,
//    including managing the team. They are set on the server, never in the dashboard.
//  - Staff roles, set by an owner under "Team": sales, finance, operations. Each gets only what its work needs.
// Staff must sign in with a verified Baalvion email. The role is read from the database on every request,
// so removing someone takes effect at once.
import { getDb } from "./db";
import { getSession, json, type Session } from "./auth";

export const ROLES = ["sales", "finance", "operations"] as const;
export type Role = "admin" | (typeof ROLES)[number];

const CAPS: Record<Role, string[]> = {
  admin: ["*"],
  sales: ["requests.read", "requests.write", "offers.create", "members.manage", "passengers.read", "emptylegs.write", "itinerary.write"],
  finance: ["requests.read", "payments.read", "payments.request"],
  operations: ["requests.read", "passengers.read", "operators.write", "emptylegs.write", "itinerary.write"],
};
export const capsOf = (r: Role) => CAPS[r];
export const can = (r: Role, cap: string) => CAPS[r].includes("*") || CAPS[r].includes(cap);

export function roleOf(s: Session): Role | null {
  if (!s.emailVerified) return null;
  if (s.isAdmin) return "admin";
  const row = getDb().prepare("SELECT role FROM staff WHERE email = ? AND active = 1").get(s.email) as { role: Role } | undefined;
  return row && (ROLES as readonly string[]).includes(row.role) ? row.role : null;
}

export async function requireStaff(req: Request, cap: string): Promise<{ s: Session; role: Role } | Response> {
  const s = await getSession(req); if (!s) return json({ error: "Please sign in." }, 401);
  const role = roleOf(s);
  if (!role) return json({ error: "Not allowed." }, 403);
  if (!can(role, cap)) return json({ error: "Your role does not include this." }, 403);
  return { s, role };
}
