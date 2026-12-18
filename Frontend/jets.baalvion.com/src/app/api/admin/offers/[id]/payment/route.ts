import { getDb, now, newId, logEvent } from "@/lib/server/db";
import { json } from "@/lib/server/auth";
import { requireStaff } from "@/lib/server/staff";
import { sendMail } from "@/lib/server/mail";
import { PROVIDERS, money, paymentsLive } from "@/lib/server/payments";
import { SITE_URL } from "@/lib/site";
export const runtime = "nodejs";
// Creates a payment request for an ACCEPTED offer. The client pays directly through the provider.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await requireStaff(req, "payments.request"); if (a instanceof Response) return a;
  const { id } = await params; const b = await req.json().catch(() => ({}));
  const db = getDb();
  const o = db.prepare("SELECT o.*, q.email AS qemail, q.name AS qname FROM offers o JOIN quotes q ON q.id = o.quote_id WHERE o.id = ?").get(id) as { id: string; quote_id: string; status: string; price_minor: number; currency: string; deposit_pct: number; qemail: string; qname: string } | undefined;
  if (!o) return json({ error: "Offer not found." }, 404);
  if (o.status !== "accepted") return json({ error: "The client must accept the offer first." }, 409);
  const kind = ["deposit", "balance", "full"].includes(b.kind) ? b.kind : null;
  const provider = PROVIDERS.find(p => p === b.provider);
  if (!kind || !provider) return json({ error: "Choose a payment type and a provider." }, 400);
  const deposit = Math.round(o.price_minor * o.deposit_pct / 100);
  const amount = kind === "full" ? o.price_minor : kind === "deposit" ? deposit : o.price_minor - deposit;
  if (amount < 1 || (kind !== "full" && o.deposit_pct === 100 && kind === "balance")) return json({ error: "Nothing to collect for that payment type." }, 400);
  if (db.prepare("SELECT 1 FROM payments WHERE offer_id = ? AND kind = ? AND status IN ('created','pending','paid')").get(id, kind)) return json({ error: "A payment of that type already exists for this offer." }, 409);
  const pid = newId("JP");
  db.prepare("INSERT INTO payments (id, offer_id, quote_id, amount_minor, currency, kind, provider, created_at, updated_at, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(pid, id, o.quote_id, amount, o.currency, kind, provider, now(), now(), a.s.email);
  logEvent(a.s.email, "payment.requested", "payment", pid, `${kind} ${money(amount, o.currency)} ${provider}`);
  if (o.qemail) await sendMail(o.qemail, `Payment request ${pid} for your Baalvion Jets trip`, `Hello ${o.qname},\n\nYour ${kind} payment of ${money(amount, o.currency)} is ready. You pay directly through ${provider}; we never see your card details.\nSign in to review the terms and pay:\n${SITE_URL}/pay/${pid}\n\nBaalvion Jets`);
  return json({ ok: true, id: pid, amount, live: paymentsLive() });
}
