import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
import { sendClientMail } from "@/lib/server/prefs";
import { money } from "@/lib/server/payments";
import { SITE_URL } from "@/lib/site";
export const runtime = "nodejs";
const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
// Creates an offer (aircraft, operator, all-in price and the payment and cancellation terms) for a request.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "offers.create"); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({}));
  const db = getDb();
  const q = db.prepare("SELECT * FROM quotes WHERE id = ?").get(id) as { email: string; name: string } | undefined;
  if (!q) return json({ error: "Request not found." }, 404);
  const price = Math.round(Number(b.price) * 100), cur = t(b.currency, 3).toUpperCase();
  const dep = Math.round(Number(b.deposit_pct ?? 100)), bal = Math.round(Number(b.balance_due_days ?? 0));
  const operator = t(b.operator, 120), aircraft = t(b.aircraft, 120), cancel = t(b.cancellation_terms, 2000);
  if (!operator || !aircraft || !cancel || !(price > 0) || !/^[A-Z]{3}$/.test(cur) || !(dep >= 1 && dep <= 100) || !(bal >= 0 && bal <= 90))
    return json({ error: "Operator, aircraft, price, currency, payment split and cancellation terms are all required." }, 400);
  const oid = newId("JO");
  db.prepare("INSERT INTO offers (id, quote_id, created_at, operator, aircraft, price_minor, currency, valid_until, inclusions, exclusions, deposit_pct, balance_due_days, cancellation_terms) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(oid, id, now(), operator, aircraft, price, cur, t(b.valid_until, 10) || null, t(b.inclusions, 1500) || null, t(b.exclusions, 1500) || null, dep, bal, cancel);
  db.prepare("UPDATE quotes SET status = 'offered', updated_at = ? WHERE id = ?").run(now(), id);
  logEvent(a.s.email, "offer.created", "offer", oid, `${id} ${money(price, cur)}`);
  if (q.email) await sendClientMail(q.email, "offers", `Your Baalvion Jets offer for request ${id}`, `Hello ${q.name},\n\nWe have an offer for your request ${id}: ${aircraft}, operated by ${operator}, ${money(price, cur)} all-in.\nSign in to see what is included, the payment split and the cancellation terms before you decide:\n${SITE_URL}/dashboard\n\nBaalvion Jets`);
  return json({ ok: true, id: oid });
}
