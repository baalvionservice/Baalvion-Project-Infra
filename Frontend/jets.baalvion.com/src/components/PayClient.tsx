"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession, api } from "@/lib/session";
import SignInGate from "./SignInGate";
import { money, pillClass, label, day } from "./Fmt";

type P = { id: string; kind: string; amount_minor: number; currency: string; provider: string; status: string };
type O = { operator: string; aircraft: string; price_minor: number; currency: string; deposit_pct: number; balance_due_days: number; cancellation_terms: string; valid_until: string | null };
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open(): void }; Cashfree?: (o: { mode: string }) => { checkout(o: Record<string, unknown>): void } } }
const loadScript = (src: string) => new Promise<void>((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = () => ok(); s.onerror = () => bad(new Error("load")); document.head.appendChild(s); });

export default function PayClient({ id }: { id: string }) {
  const s = useSession();
  const [d, setD] = useState<{ payment: P; offer: O; open: boolean } | null>(null); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const load = useCallback(async () => {
    if (s.state !== "in") return;
    const r = await api<{ payment: P; offer: O; open: boolean }>(s.token, `/api/member/payments/${id}`);
    if (r.ok) setD(r.data); else setErr(r.data.error || "Could not load this payment.");
  }, [s, id]);
  useEffect(() => { load(); }, [load]);
  if (s.state !== "in") return <SignInGate s={s} path={`/pay/${id}`} what="review and pay" />;
  if (err) return <p className="err">{err}</p>;
  if (!d) return <p className="muted">Loading…</p>;
  const { payment: p, offer: o } = d; const settled = p.status === "paid" || p.status === "refunded";

  async function pay() {
    setBusy(true); setMsg("");
    try {
      const r = await api<{ provider: string; params: Record<string, string> }>(s.token, `/api/member/payments/${id}`, { method: "POST" });
      if (!r.ok) { setMsg(r.data.error || "Could not start the payment."); return; }
      const { provider, params } = r.data;
      const poll = async () => { for (let i = 0; i < 20; i++) { await new Promise(x => setTimeout(x, 3000)); const q = await api<{ payment: P }>(s.token, `/api/member/payments/${id}`); if (q.ok && q.data.payment.status !== "pending") { setD(x => x && { ...x, payment: q.data.payment }); return; } } };
      if (provider === "razorpay" && params.key && params.orderId) {
        await loadScript("https://checkout.razorpay.com/v1/checkout.js");
        new window.Razorpay!({ key: params.key, order_id: params.orderId, amount: Number(params.amount), currency: params.currency, name: "Baalvion Jets", description: `${label(p.kind)} payment ${p.id}`, prefill: { email: s.user?.email }, handler: () => { setMsg("Payment received. Confirming…"); poll(); } }).open();
      } else if (provider === "cashfree" && params.paymentSessionId) {
        await loadScript("https://sdk.cashfree.com/js/v3/cashfree.js");
        window.Cashfree!({ mode: params.mode === "sandbox" ? "sandbox" : "production" }).checkout({ paymentSessionId: params.paymentSessionId, redirectTarget: "_self" });
      } else setMsg("This payment method is not switched on yet. Your broker will arrange another way to pay.");
    } catch { setMsg("The payment window could not open. Please try again or contact your broker."); } finally { setBusy(false); }
  }
  return (<div className="offer" style={{ maxWidth: 640 }}>
    <h4>{label(p.kind)} payment <span className={pillClass(p.status)}>{p.status}</span></h4>
    <p style={{ fontSize: 34, margin: "6px 0", color: "#fff" }}>{money(p.amount_minor, p.currency)}</p>
    <dl><dt>Flight</dt><dd>{o.aircraft}, operated by {o.operator}</dd><dt>Total price</dt><dd>{money(o.price_minor, o.currency)}</dd>
      <dt>Payment terms</dt><dd>{o.deposit_pct === 100 ? "Paid in full when you confirm." : `${o.deposit_pct}% deposit to confirm, balance due ${o.balance_due_days} days before departure.`}</dd>
      <dt>Cancellation</dt><dd>{o.cancellation_terms}</dd>
      <dt>How you pay</dt><dd>Directly through {p.provider}. Baalvion Jets never sees or stores your card details.</dd></dl>
    {msg && <p className="note" role="status">{msg}</p>}
    {settled ? <p className="okmsg">This payment is {p.status}. Thank you. {day(new Date().toISOString())}</p> :
      d.open ? <p><button className="btn" disabled={busy} onClick={pay}>{busy ? "Opening…" : `Pay ${money(p.amount_minor, p.currency)}`}</button></p> :
        <p className="note">Online payment is not switched on yet. Your broker will tell you when you can pay here.</p>}
    <p className="muted" style={{ fontSize: 13 }}>Read the <Link href="/payments" className="link">payment terms</Link>, <Link href="/refunds" className="link">refund and cancellation policy</Link> and <Link href="/terms" className="link">terms</Link>.</p>
  </div>);
}
