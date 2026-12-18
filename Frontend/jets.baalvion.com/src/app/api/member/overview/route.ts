import { getDb } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { actingMember } from "@/lib/server/delegates";
import { recordVisit } from "@/lib/server/mine";
import { refreshPayment, paymentsLive, type PaymentRow } from "@/lib/server/payments";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const a = await actingMember(req); if (a instanceof Response) return a;
  const db = getDb(); if (!a.by) recordVisit(a.s, req);
  const quotes = db.prepare("SELECT * FROM quotes WHERE member_id = ? OR (email = ? AND ? = 1) ORDER BY created_at DESC LIMIT 100").all(a.s.id, a.s.email, a.s.emailVerified ? 1 : 0) as { id: string; legs: string }[];
  const ids = quotes.map(q => q.id);
  const ph = ids.map(() => "?").join(",") || "''";
  // Offers and payment details are shown only to approved (active) members.
  const active = a.m.status === "active";
  const rawOffers = (active && ids.length ? db.prepare(`SELECT * FROM offers WHERE quote_id IN (${ph}) ORDER BY created_at DESC`).all(...ids) : []) as { operator: string }[];
  // Safety details are shown only when the operator is verified and its licence and insurance are in date. Contacts are never shared.
  const today = new Date().toISOString().slice(0, 10);
  const offers = rawOffers.map(o => {
    const op = db.prepare("SELECT aoc_expiry, insurance_expiry, safety_rating, safety_checked_on FROM operators WHERE lower(name) = lower(?) AND status = 'verified'").get(o.operator) as { aoc_expiry: string | null; insurance_expiry: string | null; safety_rating: string | null; safety_checked_on: string | null } | undefined;
    const valid = !!op && !!op.aoc_expiry && !!op.insurance_expiry && op.aoc_expiry >= today && op.insurance_expiry >= today;
    return { ...o, operator_check: valid ? op : null };
  });
  let payments = (active && ids.length ? db.prepare(`SELECT * FROM payments WHERE quote_id IN (${ph}) ORDER BY created_at DESC`).all(...ids) : []) as PaymentRow[];
  payments = await Promise.all(payments.map(refreshPayment));
  const itineraries = active && ids.length ? db.prepare(`SELECT quote_id FROM itineraries WHERE published = 1 AND quote_id IN (${ph})`).all(...ids) : [];
  // Saved passports that expire within six months, so the client can renew in time.
  const limit = new Date(Date.now() + 183 * 864e5).toISOString().slice(0, 10);
  const passportAlerts = db.prepare("SELECT id, full_name, passport_expiry FROM travellers WHERE member_id = ? AND passport_expiry <= ? ORDER BY passport_expiry").all(a.s.id, limit);
  const sharedWithMe = a.by ? [] : db.prepare("SELECT d.access, m.id AS owner_id, COALESCE(m.name, m.email) AS owner_name FROM delegates d JOIN members m ON m.id = d.owner_id WHERE lower(d.email) = lower(?) AND m.status != 'suspended'").all(a.s.email);
  return json({ acting: a.by ? { access: a.access } : null, sharedWithMe, passportAlerts, itineraries, member: a.m, quotes: quotes.map(q => ({ ...q, legs: JSON.parse(q.legs) })), offers, payments, paymentsOpen: paymentsLive() });
}
