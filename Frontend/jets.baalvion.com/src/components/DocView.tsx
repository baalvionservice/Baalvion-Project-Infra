"use client";
import { useEffect, useState } from "react";
import { useSession, api } from "@/lib/session";
import SignInGate from "./SignInGate";
import { brand } from "@/content";
import { money, day, route, label, type Leg } from "./Fmt";

type Offer = { id: string; quote_id: string; created_at: string; operator: string; aircraft: string; price_minor: number; currency: string; valid_until: string | null; inclusions: string | null; exclusions: string | null; deposit_pct: number; balance_due_days: number; cancellation_terms: string; status: string };
type Quote = { id: string; name: string; email: string; legs: Leg[]; pax: number | null; category: string | null };
type Pay = { id: string; quote_id: string; kind: string; amount_minor: number; currency: string; provider: string; status: string; provider_ref: string | null; created_at: string; updated_at: string };

// Printable documents. "Print or save as PDF" uses the browser, so what you see is exactly what you get.
export default function DocView({ kind, id }: { kind: "offer" | "receipt"; id: string }) {
  const s = useSession(); const [d, setD] = useState<{ offer?: Offer; payment?: Pay; quote: Quote } | null>(null); const [err, setErr] = useState("");
  useEffect(() => { if (s.state !== "in") return; api<{ offer?: Offer; payment?: Pay; quote: Quote }>(s.token, `/api/doc/${kind}/${id}`).then(r => r.ok ? setD(r.data) : setErr(r.data.error || "Could not load this document.")); }, [s.state, s.token, kind, id]);
  if (s.state !== "in") return <SignInGate s={s} path={`/doc/${kind}/${id}`} what="view this document" />;
  if (err) return <p className="err">{err}</p>;
  if (!d) return <p className="muted">Loading…</p>;
  const q = d.quote;
  return (<div className="doc">
    <p className="noprint"><button className="btn" onClick={() => window.print()}>Print or save as PDF</button></p>
    <header className="doc-head"><div><b className="doc-brand">{brand.name}</b><br /><span>{brand.legal}</span></div>
      <div style={{ textAlign: "right" }}><b>{kind === "offer" ? "Charter quotation" : "Payment receipt"}</b><br />Ref {kind === "offer" ? d.offer!.id : d.payment!.id}<br />{day(kind === "offer" ? d.offer!.created_at : d.payment!.updated_at)}</div></header>
    <section><h2>Prepared for</h2><p>{q.name}{q.email ? ` · ${q.email}` : ""}</p>
      <p>Trip: {route(q.legs)}<br />{q.legs.map(l => `${l.from} → ${l.to} on ${day(l.date)}`).join(" · ")}{q.pax ? <><br />Passengers: {q.pax}</> : null}<br />Request {q.id}</p></section>
    {kind === "offer" && d.offer && (() => { const o = d.offer; const dep = Math.round(o.price_minor * o.deposit_pct / 100); return (<section>
      <h2>Aircraft and price</h2>
      <table className="doc-tbl"><tbody>
        <tr><th>Aircraft</th><td>{o.aircraft}</td></tr><tr><th>Operated by</th><td>{o.operator}</td></tr>
        <tr><th>All-in price</th><td><b>{money(o.price_minor, o.currency)}</b></td></tr>
        {o.valid_until && <tr><th>Valid until</th><td>{day(o.valid_until)}</td></tr>}
        {o.inclusions && <tr><th>Included</th><td>{o.inclusions}</td></tr>}{o.exclusions && <tr><th>Not included</th><td>{o.exclusions}</td></tr>}
        <tr><th>Payment terms</th><td>{o.deposit_pct === 100 ? "Paid in full when you confirm." : `${o.deposit_pct}% deposit (${money(dep, o.currency)}) to confirm, balance ${money(o.price_minor - dep, o.currency)} due ${o.balance_due_days} days before departure.`}</td></tr>
        <tr><th>Cancellation</th><td>{o.cancellation_terms}</td></tr>
        <tr><th>Status</th><td>{label(o.status)}</td></tr></tbody></table></section>); })()}
    {kind === "receipt" && d.payment && (() => { const p = d.payment; return (<section>
      <h2>Payment</h2>
      <table className="doc-tbl"><tbody>
        <tr><th>Amount</th><td><b>{money(p.amount_minor, p.currency)}</b></td></tr><tr><th>For</th><td>{label(p.kind)} payment, {d.offer?.aircraft} operated by {d.offer?.operator}</td></tr>
        <tr><th>Paid through</th><td>{p.provider}</td></tr>{p.provider_ref && <tr><th>Provider reference</th><td>{p.provider_ref}</td></tr>}
        <tr><th>Status</th><td>{p.status}</td></tr></tbody></table>
      <p className="muted">The payment was recorded by our payment partner. We never see or store card or bank details.</p></section>); })()}
    <footer className="doc-foot"><p>{brand.full} is a brand of {brand.legal}. It is a charter broker and does not own or operate aircraft. Flights are operated by licensed operators.</p>
      <p>Call or WhatsApp {brand.phone} · {brand.email}</p></footer>
  </div>);
}
