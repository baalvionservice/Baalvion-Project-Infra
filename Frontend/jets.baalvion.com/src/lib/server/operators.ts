export const STATUSES = ["prospect", "verified", "suspended", "inactive"];
const t = (v: unknown, n: number) => { const x = String(v ?? "").trim().slice(0, n); return x || null; };
const date = (v: unknown) => { const x = String(v ?? "").trim().slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null; };
export function fields(b: Record<string, unknown>) {
  return { name: t(b.name, 120), country: t(b.country, 60), base_airport: t(b.base_airport, 8)?.toUpperCase() ?? null, contact_name: t(b.contact_name, 100), contact_email: t(b.contact_email, 120),
    contact_phone: t(b.contact_phone, 30), aoc_number: t(b.aoc_number, 60), aoc_expiry: date(b.aoc_expiry), insurance_expiry: date(b.insurance_expiry),
    safety_rating: t(b.safety_rating, 120), safety_checked_on: date(b.safety_checked_on), fleet: t(b.fleet, 500), notes: t(b.notes, 1000) };
}
