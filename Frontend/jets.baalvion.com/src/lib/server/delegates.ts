import { getDb } from "./db";
import { requireMember, json, type Member, type Session } from "./auth";

// An assistant or family office a client has given access to their account.
//   view   - can read requests, offers, payments, documents and itineraries
//   manage - can also message the broker on the client's behalf
// A delegate can never accept offers, pay, change details, or see passport numbers. The owner can remove access at any time.
export type Access = "view" | "manage";
export type Acting = { s: Session; m: Member; by: string | null; access: Access | null };

export function accessFor(delegateEmail: string, ownerId: string): Access | null {
  const r = getDb().prepare("SELECT access FROM delegates WHERE owner_id = ? AND lower(email) = lower(?)").get(ownerId, delegateEmail) as { access: Access } | undefined;
  return r?.access ?? null;
}
/** Is this signed-in person a delegate of whoever owns this request? */
export function delegateOfQuote(s: Session, ownerId: string | null, ownerEmail: string): Access | null {
  if (!s.emailVerified) return null;
  const owner = getDb().prepare("SELECT id FROM members WHERE id = ? OR lower(email) = lower(?)").get(ownerId ?? "", ownerEmail) as { id: string } | undefined;
  return owner ? accessFor(s.email, owner.id) : null;
}
/**
 * The member context for a request. Normally the signed-in client. When the browser sends x-acting-for and that person has
 * given the caller access, it is the owner's context (read from the database, never from the browser). write=true needs "manage".
 */
export async function actingMember(req: Request, write = false): Promise<Acting | Response> {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const target = req.headers.get("x-acting-for");
  if (!target || target === a.s.id) return { ...a, by: null, access: null };
  const access = accessFor(a.s.email, target);
  if (!access) return json({ error: "You do not have access to that account." }, 403);
  if (write && access !== "manage") return json({ error: "You have view-only access to this account." }, 403);
  const owner = getDb().prepare("SELECT * FROM members WHERE id = ?").get(target) as Member | undefined;
  if (!owner || owner.status === "suspended") return json({ error: "That account is not available." }, 403);
  return { s: { id: owner.id, email: owner.email, name: owner.name, phone: owner.phone, roles: [], isAdmin: false, emailVerified: true }, m: owner, by: a.s.email, access };
}
