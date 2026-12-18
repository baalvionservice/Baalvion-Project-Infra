"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession, api, signOut } from "@/lib/session";
import SignInGate from "./SignInGate";
import { money, day, pillClass, label, route, type Leg } from "./Fmt";

type Q = { id: string; created_at: string; status: string; legs: Leg[]; pax: number | null; category: string | null };
type O = { id: string; created_at: string; quote_id: string; operator: string; aircraft: string; price_minor: number; currency: string; valid_until: string | null; inclusions: string | null; exclusions: string | null; deposit_pct: number; balance_due_days: number; cancellation_terms: string; status: string };
type P = { id: string; created_at?: string; offer_id: string; quote_id: string; kind: string; amount_minor: number; currency: string; provider: string; status: string };
type M = { name: string | null; phone: string | null; company: string | null; status: "pending" | "active" | "suspended"; email: string };
type Pax = { id: string; full_name: string; nationality: string; dob: string; passport_no: string; passport_expiry: string };
const BOOKED = ["accepted", "paid", "completed"];

function Timeline({ q, offers, pays }: { q: Q; offers: O[]; pays: P[] }) {
  if (q.status === "cancelled" || q.status === "lost") return <p className="muted" style={{ margin: "8px 0" }}>This request is closed ({label(q.status)}). Contact us if you would like to reopen it.</p>;
  const steps = [
    { t: "Request received", done: true, at: q.created_at },
    { t: "Offer sent", done: offers.length > 0 || q.status !== "new" && q.status !== "in_progress", at: offers[offers.length - 1]?.created_at },
    { t: "Offer accepted", done: BOOKED.includes(q.status) || offers.some(o => o.status === "accepted") },
    { t: "Payment received", done: q.status === "paid" || q.status === "completed" || pays.some(p => p.status === "paid") },
    { t: "Trip completed", done: q.status === "completed" },
  ];
  const cur = steps.findIndex(x => !x.done);
  return (<ol className="tl" aria-label="Progress of this request">{steps.map((x, i) => <li key={x.t} className={x.done ? "done" : i === cur ? "now" : ""}><b>{x.t}</b>{x.at && x.done ? <span> · {day(x.at)}</span> : null}</li>)}</ol>);
}

function Passengers({ id, token }: { id: string; token: string }) {
  const [list, setList] = useState<Pax[] | null>(null); const [msg, setMsg] = useState(""); const base = `/api/member/quotes/${id}/passengers`;
  const load = useCallback(async () => { const r = await api<{ passengers: Pax[] }>(token, base); if (r.ok) setList(r.data.passengers); }, [token, base]);
  useEffect(() => { load(); }, [load]);
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const r = await api(token, base, { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    setMsg(r.ok ? "Passenger added." : r.data.error || "Failed."); if (r.ok) { form.reset(); load(); }
  }
  return (<div className="offer" style={{ background: "#10163a" }}>
    <h4>Passengers</h4>
    <p className="muted" style={{ marginTop: 0 }}>Operators and authorities need these details before the flight. Enter each name exactly as on the passport. We use them only to arrange this trip.</p>
    {list && list.length === 0 && <p className="muted">No passengers added yet.</p>}
    {list && list.map(p => <p key={p.id} style={{ margin: "4px 0", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}><b>{p.full_name}</b><span className="muted">{p.nationality} · passport {p.passport_no.slice(0, 2)}•••{p.passport_no.slice(-2)} · expires {day(p.passport_expiry)}</span>
      <button className="btn small alt" onClick={async () => { const r = await api(token, `${base}?pid=${p.id}`, { method: "DELETE" }); setMsg(r.ok ? "Removed." : r.data.error || "Failed."); load(); }}>Remove</button></p>)}
    {msg && <p className="note" role="status">{msg}</p>}
    <form className="fm" onSubmit={add}>
      <div className="row"><label>Full name as on passport<input name="full_name" required maxLength={100} autoComplete="off" /></label><label>Nationality<input name="nationality" required maxLength={60} autoComplete="off" /></label></div>
      <div className="row"><label>Date of birth<input name="dob" type="date" required /></label><label>Passport expiry<input name="passport_expiry" type="date" required /></label></div>
      <label>Passport number<input name="passport_no" required maxLength={20} autoComplete="off" /></label>
      <button className="btn small" type="submit">Add passenger</button></form>
  </div>);
}

type Msg = { id: string; created_at: string; side: string; author: string; body: string };
function Messages({ id, token }: { id: string; token: string }) {
  const [list, setList] = useState<Msg[] | null>(null); const [msg, setMsg] = useState(""); const base = `/api/member/quotes/${id}/messages`;
  const load = useCallback(async () => { const r = await api<{ messages: Msg[] }>(token, base); if (r.ok) setList(r.data.messages); }, [token, base]);
  useEffect(() => { load(); }, [load]);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const body = String(new FormData(form).get("body") || "");
    const r = await api(token, base, { method: "POST", body: JSON.stringify({ body }) }); setMsg(r.ok ? "Sent. We will reply here and email you when we do." : r.data.error || "Failed."); if (r.ok) { form.reset(); load(); }
  }
  return (<details className="offer" style={{ background: "#10163a" }} open={!!list && list.length > 0}>
    <summary><b>Messages with your broker</b>{list && list.length > 0 ? <span className="muted"> · {list.length}</span> : null}</summary>
    {list && list.length === 0 && <p className="muted">No messages yet. Ask a question or share a detail about this trip.</p>}
    {list && list.map(m => <p key={m.id} style={{ margin: "6px 0", padding: "6px 10px", borderRadius: 10, background: m.side === "staff" ? "#1b2250" : "#14301f", maxWidth: 560, marginLeft: m.side === "client" ? "auto" : 0 }}><span className="muted">{m.side === "staff" ? "Baalvion Jets" : "You"} · {new Date(m.created_at).toLocaleString("en-GB")}</span><br />{m.body}</p>)}
    {msg && <p className="note" role="status">{msg}</p>}
    <form onSubmit={send} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}><input name="body" aria-label="Your message" placeholder="Write a message to your broker" maxLength={2000} required style={{ flex: "1 1 260px" }} /><button className="btn small" type="submit">Send</button></form>
  </details>);
}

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
          <Timeline q={q} offers={offers} pays={pays} />
          <p className="muted" style={{ margin: 0 }}>Request {q.id} · {day(q.created_at)} · {q.legs[0]?.date}{q.pax ? ` · ${q.pax} passengers` : ""}{q.category ? ` · ${q.category}` : ""}</p>
          {offers.map(o => (<div key={o.id} className="offer" style={{ background: "#10163a" }}>
            <h4>{o.aircraft} · {money(o.price_minor, o.currency)} <span className={pillClass(o.status)}>{o.status}</span> <a className="link" style={{ fontSize: 14 }} href={`/doc/offer/${o.id}`} target="_blank" rel="noreferrer">Quotation (print or PDF)</a></h4>
            <dl><dt>Operator</dt><dd>{o.operator}</dd>
              {o.valid_until && <><dt>Valid until</dt><dd>{day(o.valid_until)}</dd></>}
              {o.inclusions && <><dt>Included</dt><dd>{o.inclusions}</dd></>}
              {o.exclusions && <><dt>Not included</dt><dd>{o.exclusions}</dd></>}
              <dt>Payment terms</dt><dd>{o.deposit_pct === 100 ? "Paid in full when you confirm." : `${o.deposit_pct}% deposit (${money(Math.round(o.price_minor * o.deposit_pct / 100), o.currency)}) to confirm, balance ${money(o.price_minor - Math.round(o.price_minor * o.deposit_pct / 100), o.currency)} due ${o.balance_due_days} days before departure.`}</dd>
              <dt>Cancellation</dt><dd>{o.cancellation_terms}</dd></dl>
            {o.status === "sent" && <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><button className="btn small" onClick={() => respond(o.id, "accept")}>Accept offer</button><button className="btn small alt" onClick={() => respond(o.id, "decline")}>Decline</button></p>}
          </div>))}
          {pays.map(p => (<p key={p.id} style={{ margin: "8px 0" }}>{label(p.kind)} payment {money(p.amount_minor, p.currency)} <span className={pillClass(p.status)}>{p.status}</span> {p.status !== "paid" && p.status !== "refunded" && <Link className="btn small" href={`/pay/${p.id}`}>Review and pay</Link>} {(p.status === "paid" || p.status === "refunded") && <a className="link" href={`/doc/receipt/${p.id}`} target="_blank" rel="noreferrer">Receipt (print or PDF)</a>}</p>))}
          {(BOOKED.includes(q.status) || offers.some(o => o.status === "accepted")) && m.status === "active" && <Passengers id={q.id} token={s.token} />}
          <Messages id={q.id} token={s.token} />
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
