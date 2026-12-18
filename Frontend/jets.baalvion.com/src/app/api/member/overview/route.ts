import { getDb } from "@/lib/server/db";
import { requireMember, json } from "@/lib/server/auth";
import { refreshPayment, paymentsLive, type PaymentRow } from "@/lib/server/payments";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const a = await requireMember(req); if (a instanceof Response) return a;
  const db = getDb();
  const quotes = db.prepare("SELECT * FROM quotes WHERE member_id = ? OR (email = ? AND ? = 1) ORDER BY created_at DESC LIMIT 100").all(a.s.id, a.s.email, a.s.emailVerified ? 1 : 0) as { id: string; legs: string }[];
  const ids = quotes.map(q => q.id);
  const ph = ids.map(() => "?").join(",") || "''";
  // Offers and payment details are shown only to approved (active) members.
  const active = a.m.status === "active";
  const offers = active && ids.length ? db.prepare(`SELECT * FROM offers WHERE quote_id IN (${ph}) ORDER BY created_at DESC`).all(...ids) : [];
  let payments = (active && ids.length ? db.prepare(`SELECT * FROM payments WHERE quote_id IN (${ph}) ORDER BY created_at DESC`).all(...ids) : []) as PaymentRow[];
  payments = await Promise.all(payments.map(refreshPayment));
  const itineraries = active && ids.length ? db.prepare(`SELECT quote_id FROM itineraries WHERE published = 1 AND quote_id IN (${ph})`).all(...ids) : [];
  return json({ itineraries, member: a.m, quotes: quotes.map(q => ({ ...q, legs: JSON.parse(q.legs) })), offers, payments, paymentsOpen: paymentsLive() });
}
