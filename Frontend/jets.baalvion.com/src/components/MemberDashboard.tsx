"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession, api, signOut } from "@/lib/session";
import SignInGate from "./SignInGate";
import { money, day, pillClass, label, route, type Leg } from "./Fmt";

type Q = { id: string; created_at: string; status: string; legs: Leg[]; pax: number | null; category: string | null };
type O = { id: string; quote_id: string; operator: string; aircraft: string; price_minor: number; currency: string; valid_until: string | null; inclusions: string | null; exclusions: string | null; deposit_pct: number; balance_due_days: number; cancellation_terms: string; status: string };
type P = { id: string; offer_id: string; quote_id: string; kind: string; amount_minor: number; currency: string; provider: string; status: string };
type M = { name: string | null; phone: string | null; company: string | null; status: "pending" | "active" | "suspended"; email: string };
type Ov = { member: M; quotes: Q[]; offers: O[]; payments: P[]; paymentsOpen: boolean; error?: string };

export default function MemberDashboard() {
  const s = useSession();
  const [d, setD] = useState<Ov | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    if (s.state !== "in") return;
    const r = await api<Ov>(s.token, "/api/member/overview");
    if (r.ok) setD(r.data); else setErr(r.data.error || "Could not load your dashboard.");
  }, [s]);
  useEffect(() => { load(); }, [load]);

  if (s.state !== "in") return <SignInGate s={s} path="/dashboard" what="your member area" />;
  if (err) return <p className="err">{err}</p>;
  if (!d) return <p className="muted">Loading…</p>;
  const m = d.member;
  async function respond(id: string, decision: "accept" | "decline") {
    setMsg(""); const r = await api(s.token, `/api/member/offers/${id}`, { method: "POST", body: JSON.stringify({ decision }) });
    setMsg(r.ok ? (decision === "accept" ? "Offer accepted. Your broker will send the payment request." : "Offer declined.") : r.data.error || "Failed."); load();
  }
  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const r = await api(s.token, "/api/member/profile", { method: "PATCH", body: JSON.stringify({ name: f.get("name"), phone: f.get("phone"), company: f.get("company") }) });
    setMsg(r.ok ? "Profile saved." : r.data.error || "Failed."); load();
  }
  return (<>
    <p className="muted">Signed in as {m.email} · <span className={pillClass(m.status)}>{m.status === "pending" ? "membership under review" : m.status}</span> · <button className="link" onClick={() => signOut(s.token)}>Sign out</button></p>
    {m.status === "pending" && <p className="note">Thank you for joining. We review every new member before offers and payments are shown here. You can already see your requests below, and your broker will be in touch.</p>}
    {msg && <p className="note" role="status">{msg}</p>}

    <h2>Your flight requests</h2>
    {d.quotes.length === 0 ? <p className="muted">No requests yet. <Link href="/#book" className="link">Request a flight</Link> and it will appear here.</p> :
      d.quotes.map(q => {
        const offers = d.offers.filter(o => o.quote_id === q.id), pays = d.payments.filter(p => p.quote_id === q.id);
        return (<div key={q.id} className="offer"><h4>{route(q.legs)} <span className={pillClass(q.status)}>{label(q.status)}</span></h4>
          <p className="muted" style={{ margin: 0 }}>Request {q.id} · {day(q.created_at)} · {q.legs[0]?.date}{q.pax ? ` · ${q.pax} passengers` : ""}{q.category ? ` · ${q.category}` : ""}</p>
          {offers.map(o => (<div key={o.id} className="offer" style={{ background: "#10163a" }}>
            <h4>{o.aircraft} · {money(o.price_minor, o.currency)} <span className={pillClass(o.status)}>{o.status}</span></h4>
            <dl><dt>Operator</dt><dd>{o.operator}</dd>
              {o.valid_until && <><dt>Valid until</dt><dd>{day(o.valid_until)}</dd></>}
              {o.inclusions && <><dt>Included</dt><dd>{o.inclusions}</dd></>}
              {o.exclusions && <><dt>Not included</dt><dd>{o.exclusions}</dd></>}
              <dt>Payment terms</dt><dd>{o.deposit_pct === 100 ? "Paid in full when you confirm." : `${o.deposit_pct}% deposit (${money(Math.round(o.price_minor * o.deposit_pct / 100), o.currency)}) to confirm, balance ${money(o.price_minor - Math.round(o.price_minor * o.deposit_pct / 100), o.currency)} due ${o.balance_due_days} days before departure.`}</dd>
              <dt>Cancellation</dt><dd>{o.cancellation_terms}</dd></dl>
            {o.status === "sent" && <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><button className="btn small" onClick={() => respond(o.id, "accept")}>Accept offer</button><button className="btn small alt" onClick={() => respond(o.id, "decline")}>Decline</button></p>}
          </div>))}
          {pays.map(p => (<p key={p.id} style={{ margin: "8px 0" }}>{label(p.kind)} payment {money(p.amount_minor, p.currency)} <span className={pillClass(p.status)}>{p.status}</span> {p.status !== "paid" && p.status !== "refunded" && <Link className="btn small" href={`/pay/${p.id}`}>Review and pay</Link>}</p>))}
        </div>);
      })}

    <h2>Your details</h2>
    <form className="fm" onSubmit={saveProfile}>
      <label>Name<input name="name" defaultValue={m.name ?? ""} maxLength={100} /></label>
      <label>Phone or WhatsApp<input name="phone" defaultValue={m.phone ?? ""} maxLength={30} /></label>
      <label>Company (optional)<input name="company" defaultValue={m.company ?? ""} maxLength={120} /></label>
      <button className="btn" type="submit">Save</button></form>
  </>);
}
