import { getDb } from "./db";
import { sendMail } from "./mail";

// What a client can choose. Payment requests and account or security messages are always sent.
export const TOPICS = ["offers", "messages", "trips"] as const;
export type Topic = (typeof TOPICS)[number];
export type Travel = { home_airport: string; aircraft: string; catering: string; notes: string };
export type SavedRoute = { id: string; from: string; to: string; pax: number };
export type Prefs = { notify: Record<Topic, boolean>; travel: Travel; routes: SavedRoute[] };
const BLANK_TRAVEL: Travel = { home_airport: "", aircraft: "", catering: "", notes: "" };

export function readPrefs(raw: string | null | undefined): Prefs {
  let p: Record<string, unknown> = {};
  try { p = JSON.parse(raw || "{}") ?? {}; } catch { p = {}; }
  const n = (p.notify ?? {}) as Record<string, unknown>;
  const tr = (p.travel ?? {}) as Record<string, unknown>;
  return {
    notify: Object.fromEntries(TOPICS.map(t => [t, typeof n[t] === "boolean" ? n[t] : true])) as Record<Topic, boolean>,
    travel: Object.fromEntries(Object.keys(BLANK_TRAVEL).map(k => [k, typeof tr[k] === "string" ? tr[k] : ""])) as Travel,
    routes: Array.isArray(p.routes) ? (p.routes as SavedRoute[]).filter(r => r && typeof r.id === "string" && typeof r.from === "string" && typeof r.to === "string").slice(0, 10) : [],
  };
}
export function prefsFor(email: string): Prefs {
  const r = getDb().prepare("SELECT prefs FROM members WHERE lower(email) = lower(?)").get(email) as { prefs: string | null } | undefined;
  return readPrefs(r?.prefs);
}
/** Email to a client about their trip, unless they switched that kind of email off. They are never left without the in-panel notice. */
export async function sendClientMail(to: string, topic: Topic, subject: string, text: string) {
  if (!prefsFor(to).notify[topic]) return false;
  return sendMail(to, subject, text);
}
