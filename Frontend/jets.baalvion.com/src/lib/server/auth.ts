// Sign-in is central (auth.baalvion.com). We never verify tokens ourselves: the central identity
// service confirms the bearer token (GET /me); we then read the roles from that same, confirmed token.
import { createHash } from "node:crypto";
import { getDb, now, logEvent } from "./db";
import { sendMail } from "./mail";

const ME_URL = process.env.AUTH_ME_URL || "https://api.baalvion.com/api/v1/identity/auth/v1/auth/me";
export type Session = { id: string; email: string; name: string | null; phone: string | null; roles: string[]; isAdmin: boolean; emailVerified: boolean };
const cache = new Map<string, { at: number; s: Session }>();

const admins = () => (process.env.JETS_ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

function rolesFrom(token: string): string[] {
  try {
    const p = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    const r = p.roles ?? p.role ?? [];
    return (Array.isArray(r) ? r : [r]).map(String);
  } catch { return []; }
}

export async function getSession(req: Request): Promise<Session | null> {
  const h = req.headers.get("authorization") || "";
  if (!h.startsWith("Bearer ")) return null;
  const token = h.slice(7).trim(); if (token.length < 20) return null;
  const key = createHash("sha256").update(token).digest("hex");
  const hit = cache.get(key); if (hit && Date.now() - hit.at < 30_000) return hit.s;
  try {
    const res = await fetch(ME_URL, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const u = ((await res.json()) as { data?: Record<string, unknown> }).data;
    if (!u || typeof u.email !== "string" || !u.id) return null;
    const email = u.email.toLowerCase(); const roles = rolesFrom(token);
    const s: Session = {
      id: String(u.id), email, name: (u.fullName as string) || null, phone: (u.phone as string) || null, roles,
      isAdmin: roles.includes("super_admin") || admins().includes(email), emailVerified: !!u.emailVerified,
    };
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: Date.now(), s });
    return s;
  } catch { return null; }
}

/** Member row for a signed-in person; created as 'pending' the first time we see them. */
export function ensureMember(s: Session) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM members WHERE id = ?").get(s.id) as Member | undefined;
  if (row) { db.prepare("UPDATE members SET last_seen = ?, name = COALESCE(name, ?) WHERE id = ?").run(now(), s.name, s.id); return row; }
  db.prepare("INSERT INTO members (id, email, name, phone, status, created_at, last_seen) VALUES (?,?,?,?,?,?,?)")
    .run(s.id, s.email, s.name, s.phone, s.isAdmin ? "active" : "pending", now(), now());
  logEvent(s.email, "member.joined", "member", s.id);
  if (!s.isAdmin) void sendMail(process.env.QUOTE_TO || "founder@baalvion.com", `New Baalvion Jets member waiting for approval: ${s.email}`, `${s.name || "A new member"} (${s.email}) signed in to Baalvion Jets for the first time.\nReview and approve them in the admin dashboard.`);
  return db.prepare("SELECT * FROM members WHERE id = ?").get(s.id) as Member;
}
export type Member = { id: string; email: string; name: string | null; phone: string | null; company: string | null; status: "pending" | "active" | "suspended"; created_at: string; last_seen: string | null; manager_name?: string | null; manager_email?: string | null; manager_phone?: string | null; prefs?: string | null };

export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });
export async function requireMember(req: Request): Promise<{ s: Session; m: Member } | Response> {
  const s = await getSession(req); if (!s) return json({ error: "Please sign in." }, 401);
  if (!s.emailVerified) return json({ error: "Please verify your email address first." }, 403);
  const m = ensureMember(s); if (m.status === "suspended") return json({ error: "This account is suspended." }, 403);
  return { s, m };
}
export async function requireAdmin(req: Request): Promise<{ s: Session } | Response> {
  const s = await getSession(req); if (!s) return json({ error: "Please sign in." }, 401);
  if (!s.isAdmin || !s.emailVerified) return json({ error: "Not allowed." }, 403);
  return { s };
}
