// Trip itinerary: shared types and the calendar file builder (used by server and browser).
export const LEG_STATUSES = ["scheduled", "delayed", "departed", "landed", "cancelled"] as const;
export type LegStatus = (typeof LEG_STATUSES)[number];
// Times are the local time at each airport, written as YYYY-MM-DDTHH:mm. We do not guess time zones.
export type ItLeg = { from: string; to: string; departs: string; arrives: string; aircraft: string; tail: string; crew: string; ground: string; notes: string; status: LegStatus };
export type Itinerary = { legs: ItLeg[]; published: boolean; updated_at: string | null };

const stamp = (t: string) => t.replace(/[-:]/g, "") + "00";
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** iCalendar file with one event per leg. Times are "floating": they show as the local time written in the itinerary. */
export function buildIcs(quoteId: string, legs: ItLeg[]): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Baalvion Jets//Itinerary//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  legs.forEach((l, i) => {
    if (l.status === "cancelled") return;
    const end = l.arrives || l.departs;
    lines.push("BEGIN:VEVENT", `UID:${quoteId}-${i}@jets.baalvion.com`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
      `DTSTART:${stamp(l.departs)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(`Flight ${l.from} to ${l.to}`)}`,
      `DESCRIPTION:${esc([`Request ${quoteId}`, l.aircraft && `Aircraft: ${l.aircraft}${l.tail ? ` (${l.tail})` : ""}`, l.crew && `Crew: ${l.crew}`, l.ground && `Ground contact: ${l.ground}`, l.notes, "Times are local to each airport."].filter(Boolean).join("\n"))}`,
      `LOCATION:${esc(l.from)}`, "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
