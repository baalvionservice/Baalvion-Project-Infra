import { getDb, logEvent } from "./db";
import type { Session } from "./auth";
/** The ids of every request that belongs to this client. */
export function myQuoteIds(s: Session): string[] {
  return (getDb().prepare("SELECT id FROM quotes WHERE member_id = ? OR (email = ? AND ? = 1)").all(s.id, s.email, s.emailVerified ? 1 : 0) as { id: string }[]).map(r => r.id);
}
/** Remembers that the client opened their member area (at most once every 30 minutes), with a short device label. Shown to them under Privacy and security. */
export function recordVisit(s: Session, req: Request) {
  const db = getDb();
  if (db.prepare("SELECT 1 FROM events WHERE actor = ? AND action = 'member.visit' AND ts > ?").get(s.email, new Date(Date.now() - 18e5).toISOString())) return;
  const ua = req.headers.get("user-agent") || "";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "unknown device";
  logEvent(s.email, "member.visit", "member", s.id, `${browser} on ${os}`);
}
export const marks = (n: number) => Array(n).fill("?").join(",") || "''";
