// Payments go through the central payment-service gateway. Provider keys live in the admin console
// ("Integrations & Keys", site slug below); this app never holds them. Only the confirmed status is stored here.
import { randomUUID } from "node:crypto";
import { getDb, now, logEvent } from "./db";

const SERVICE = process.env.PAYMENT_SERVICE_URL || "http://app-payments:3015";
const SITE = process.env.PAYMENT_SITE_SLUG || "baalvion-jets";
export const PROVIDERS = ["razorpay", "cashfree", "payu", "stripe", "paypal"] as const;
export type Provider = (typeof PROVIDERS)[number];
// Payment links are off until the owner has confirmed live (not test) keys for this site.
export const paymentsLive = () => process.env.JETS_PAYMENTS_LIVE === "1" && !!process.env.INTERNAL_SERVICE_SECRET;

export type Gw = { id: string; status: string; providerRef?: string; clientParams?: Record<string, string> };
async function call(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data?: Gw }> {
  const res = await fetch(`${SERVICE}${path}${path.includes("?") ? "&" : "?"}site=${encodeURIComponent(SITE)}`, {
    ...init, signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", "x-internal-secret": process.env.INTERNAL_SERVICE_SECRET || "", "x-internal-service": "jets-web", ...(init.headers || {}) },
  });
  const j = (await res.json().catch(() => null)) as { data?: Gw } & Gw | null;
  return { ok: res.ok, status: res.status, data: (j?.data ?? j) as Gw | undefined };
}

export type PaymentRow = { id: string; offer_id: string; quote_id: string; amount_minor: number; currency: string; kind: string; provider: Provider; status: string; gateway_id: string | null; provider_ref: string | null; created_at: string; updated_at: string };

export async function startPayment(p: PaymentRow, who: { name: string | null; email: string; phone: string | null }) {
  const r = await call("/v1/gateway/payments", {
    method: "POST", headers: { "idempotency-key": `${p.id}-${p.gateway_id ? "r" : "1"}-${randomUUID().slice(0, 8)}` },
    body: JSON.stringify({ provider: p.provider, method: "CARD", amount: p.amount_minor, currency: p.currency, orderRef: p.id,
      customer: { name: who.name ?? "", email: who.email, phone: who.phone ?? "" }, metadata: { paymentId: p.id, offerId: p.offer_id, quoteId: p.quote_id } }),
  });
  const ref = r.data?.providerRef ?? "";
  if (!r.ok || !r.data?.clientParams) return { error: "Online payment is not available right now. Please contact your broker." as const };
  // A simulated order (account without live keys) must never be shown to a client as a real payment.
  if (/mock/i.test(ref) || Object.values(r.data.clientParams).some(v => /mock/i.test(String(v)))) {
    logEvent("system", "payment.refused_simulated", "payment", p.id, p.provider);
    return { error: "Online payment is not switched on for this method yet. Please contact your broker." as const };
  }
  getDb().prepare("UPDATE payments SET gateway_id = ?, provider_ref = ?, status = 'pending', updated_at = ? WHERE id = ?").run(r.data.id, ref, now(), p.id);
  return { params: r.data.clientParams, provider: p.provider };
}

const map = (s: string) => ({ CAPTURED: "paid", AUTHORIZED: "pending", CREATED: "pending", FAILED: "failed", REFUNDED: "refunded" } as Record<string, string>)[s] ?? "pending";
/** Ask the gateway for the confirmed state (the signed provider webhook is what actually moves it). */
export async function refreshPayment(p: PaymentRow): Promise<PaymentRow> {
  if (!p.gateway_id || p.status === "paid" || p.status === "refunded") return p;
  try {
    const r = await call(`/v1/gateway/payments/${encodeURIComponent(p.gateway_id)}`);
    if (r.ok && r.data?.status) {
      const st = map(r.data.status);
      if (st !== p.status) {
        getDb().prepare("UPDATE payments SET status = ?, updated_at = ? WHERE id = ?").run(st, now(), p.id);
        logEvent("gateway", `payment.${st}`, "payment", p.id, p.provider);
        if (st === "paid") getDb().prepare("UPDATE quotes SET status = 'paid', updated_at = ? WHERE id = ? AND status IN ('accepted','offered')").run(now(), p.quote_id);
        return { ...p, status: st };
      }
    }
  } catch { /* leave as is */ }
  return p;
}
export const money = (minor: number, cur: string) => new Intl.NumberFormat(cur === "INR" ? "en-IN" : "en-US", { style: "currency", currency: cur }).format(minor / 100);
