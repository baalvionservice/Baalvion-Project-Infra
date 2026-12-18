export const money = (minor: number, cur: string) => new Intl.NumberFormat(cur === "INR" ? "en-IN" : "en-US", { style: "currency", currency: cur }).format(minor / 100);
export const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", ...(iso.length === 10 ? { timeZone: "UTC" } : {}) }) : ""); // a date without a time is a calendar date: never shift it by the viewer's time zone
export const pillClass = (s: string) => (["paid", "accepted", "active", "completed"].includes(s) ? "pill ok" : ["failed", "declined", "suspended", "cancelled", "lost", "refunded"].includes(s) ? "pill bad" : "pill warn");
export const label = (s: string) => s.replace(/_/g, " ");
export type Leg = { from: string; to: string; date: string };
export const route = (legs: Leg[]) => legs.map(l => `${l.from} → ${l.to}`).join(", ");
