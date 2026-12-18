import { getDb } from "./db";
import { sendMail } from "./mail";

// What a client can choose. Payment requests and account or security messages are always sent.
export const TOPICS = ["offers", "messages", "trips"] as const;
export type Topic = (typeof TOPICS)[number];
export type Prefs = { notify: Record<Topic, boolean> };
const DEFAULT: Prefs = { notify: { offers: true, messages: true, trips: true } };

export function readPrefs(raw: string | null | undefined): Prefs {
  try { const p = JSON.parse(raw || "{}"); return { notify: { ...DEFAULT.notify, ...Object.fromEntries(TOPICS.filter(t => typeof p?.notify?.[t] === "boolean").map(t => [t, p.notify[t]])) } }; } catch { return DEFAULT; }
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
