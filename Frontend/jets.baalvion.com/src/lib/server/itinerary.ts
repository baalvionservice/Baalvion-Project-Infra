import { getDb, now } from "./db";
import { LEG_STATUSES, type ItLeg, type Itinerary } from "../itinerary";

const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const real = (v: string) => DT.test(v) && !Number.isNaN(Date.parse(v + ":00Z"));

/** Validates what staff typed. Returns the cleaned legs or a message that says what to fix. */
export function cleanLegs(input: unknown): ItLeg[] | string {
  if (!Array.isArray(input) || input.length < 1 || input.length > 8) return "Add between 1 and 8 flights.";
  const out: ItLeg[] = [];
  for (let i = 0; i < input.length; i++) {
    const r = (input[i] ?? {}) as Record<string, unknown>; const n = i + 1;
    const l: ItLeg = { from: t(r.from, 60), to: t(r.to, 60), departs: t(r.departs, 16), arrives: t(r.arrives, 16), aircraft: t(r.aircraft, 80), tail: t(r.tail, 20), crew: t(r.crew, 200), ground: t(r.ground, 300), notes: t(r.notes, 500), status: (LEG_STATUSES as readonly string[]).includes(String(r.status)) ? (r.status as ItLeg["status"]) : "scheduled" };
    if (!l.from || !l.to) return `Flight ${n}: enter where it leaves from and where it goes.`;
    if (!real(l.departs)) return `Flight ${n}: enter the departure date and time.`;
    if (l.arrives && !real(l.arrives)) return `Flight ${n}: the arrival time is not valid.`;
    out.push(l);
  }
  return out;
}

export function readItinerary(quoteId: string): Itinerary | null {
  const r = getDb().prepare("SELECT data, published, updated_at FROM itineraries WHERE quote_id = ?").get(quoteId) as { data: string; published: number; updated_at: string } | undefined;
  return r ? { legs: JSON.parse(r.data), published: !!r.published, updated_at: r.updated_at } : null;
}
export function saveItinerary(quoteId: string, legs: ItLeg[], published: boolean, by: string) {
  getDb().prepare("INSERT INTO itineraries (quote_id, data, published, updated_at, updated_by) VALUES (?,?,?,?,?) ON CONFLICT(quote_id) DO UPDATE SET data = excluded.data, published = excluded.published, updated_at = excluded.updated_at, updated_by = excluded.updated_by")
    .run(quoteId, JSON.stringify(legs), published ? 1 : 0, now(), by);
}
