"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession, api, signOut, setActingFor, getActingFor } from "@/lib/session";
import SignInGate from "./SignInGate";
import PanelShell, { PanelFrame, type NavItem } from "./panel/PanelShell";
import { useHashRoute } from "./panel/useHashRoute";
import Icon from "./panel/Icon";
import Itinerary from "./member/Itinerary";
import Notifications from "./member/Notifications";
import Access from "./member/Access";
import Preferences from "./member/Preferences";
import Extras from "./member/Extras";
import Privacy from "./member/Privacy";
import Travellers, { type Traveller } from "./member/Travellers";
import { brand } from "@/content";
import { money, day, pillClass, label, route as routeText, type Leg } from "./Fmt";

type Q = { id: string; created_at: string; status: string; legs: Leg[]; pax: number | null; category: string | null };
type O = { id: string; created_at: string; quote_id: string; operator: string; aircraft: string; price_minor: number; currency: string; valid_until: string | null; inclusions: string | null; exclusions: string | null; deposit_pct: number; balance_due_days: number; cancellation_terms: string; status: string; operator_check: { aoc_expiry: string; insurance_expiry: string; safety_rating: string | null; safety_checked_on: string | null } | null };
type P = { id: string; created_at?: string; offer_id: string; quote_id: string; kind: string; amount_minor: number; currency: string; provider: string; status: string };
type M = { name: string | null; phone: string | null; company: string | null; status: "pending" | "active" | "suspended"; email: string; manager_name: string | null; manager_email: string | null; manager_phone: string | null };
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
  const [list, setList] = useState<Pax[] | null>(null); const [saved, setSaved] = useState<Traveller[]>([]); const [msg, setMsg] = useState(""); const base = `/api/member/quotes/${id}/passengers`;
  useEffect(() => { api<{ travellers: Traveller[] }>(token, "/api/member/travellers").then(r => r.ok && setSaved(r.data.travellers)); }, [token]);
  async function addSaved(tid: string) { const r = await api(token, base, { method: "POST", body: JSON.stringify({ traveller_id: tid }) }); setMsg(r.ok ? "Passenger added." : r.data.error || "Failed."); if (r.ok) load(); }
  const load = useCallback(async () => { const r = await api<{ passengers: Pax[] }>(token, base); if (r.ok) setList(r.data.passengers); }, [token, base]);
  useEffect(() => { load(); }, [load]);
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const fd = new FormData(form); const r = await api(token, base, { method: "POST", body: JSON.stringify({ ...Object.fromEntries(fd), save: fd.get("save") === "on" }) });
    setMsg(r.ok ? "Passenger added." : r.data.error || "Failed."); if (r.ok) { form.reset(); load(); }
  }
  return (<div>
    <p className="muted" style={{ marginTop: 0 }}>Operators and authorities need these details before the flight. Enter each name exactly as on the passport. We use them only to arrange this trip.</p>
    {list && list.length === 0 && <p className="muted">No passengers added yet.</p>}
    {list && list.map(p => <p key={p.id} style={{ margin: "4px 0", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}><b>{p.full_name}</b><span className="muted">{p.nationality} · passport {p.passport_no.slice(0, 2)}•••{p.passport_no.slice(-2)} · expires {day(p.passport_expiry)}</span>
      <button className="btn small alt" onClick={async () => { const r = await api(token, `${base}?pid=${p.id}`, { method: "DELETE" }); setMsg(r.ok ? "Removed." : r.data.error || "Failed."); load(); }}>Remove</button></p>)}
    {msg && <p className="note" role="status">{msg}</p>}
    {saved.filter(t => !(list ?? []).some(p => p.full_name === t.full_name)).length > 0 && <p style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}><span className="muted">Add from your saved travellers:</span>{saved.filter(t => !(list ?? []).some(p => p.full_name === t.full_name)).map(t => <button key={t.id} className="btn small alt" onClick={() => addSaved(t.id)}>{t.full_name}</button>)}</p>}
    <form className="fm" onSubmit={add}>
      <div className="row"><label>Full name as on passport<input name="full_name" required maxLength={100} autoComplete="off" /></label><label>Nationality<input name="nationality" required maxLength={60} autoComplete="off" /></label></div>
      <div className="row"><label>Date of birth<input name="dob" type="date" required /></label><label>Passport expiry<input name="passport_expiry" type="date" required /></label></div>
      <label>Passport number<input name="passport_no" required maxLength={20} autoComplete="off" /></label>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" name="save" style={{ width: 18, height: 18 }} /> Save this traveller for my next trips</label>
      <button className="btn small" type="submit">Add passenger</button></form>
  </div>);
}

type Msg = { id: string; created_at: string; side: string; author: string; body: string };
function Messages({ id, token, prefill, readOnly }: { id: string; token: string; prefill?: string; readOnly?: boolean }) {
  const [list, setList] = useState<Msg[] | null>(null); const [msg, setMsg] = useState(""); const base = `/api/member/quotes/${id}/messages`;
  const load = useCallback(async () => { const r = await api<{ messages: Msg[] }>(token, base); if (r.ok) setList(r.data.messages); }, [token, base]);
  useEffect(() => { load(); }, [load]);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const body = String(new FormData(form).get("body") || "");
    const r = await api(token, base, { method: "POST", body: JSON.stringify({ body }) }); setMsg(r.ok ? "Sent. We will reply here and email you when we do." : r.data.error || "Failed."); if (r.ok) { form.reset(); load(); }
  }
  return (<div>
    {list && list.length === 0 && <p className="muted">No messages yet. Ask a question or share a detail about this trip.</p>}
    {list && list.map(m => <p key={m.id} className={"pn-bubble" + (m.side === "client" ? " mine" : "")}><span className="muted">{m.side === "staff" ? "Baalvion Jets" : "You"} · {new Date(m.created_at).toLocaleString("en-GB")}</span><br />{m.body}</p>)}
    {msg && <p className="note" role="status">{msg}</p>}
    {!readOnly && <form onSubmit={send} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}><input name="body" key={prefill} defaultValue={prefill} aria-label="Your message" placeholder="Write a message to your broker" maxLength={2000} required style={{ flex: "1 1 260px" }} /><button className="btn small" type="submit">Send</button></form>}
  </div>);
}

function Manager({ m }: { m: M }) {
  const digits = (m.manager_phone || "").replace(/\D/g, "");
  const initials = (m.manager_name || "?").split(/\s+/).map(x => x[0]).slice(0, 2).join("").toUpperCase();
  return (<section className="pn-card pn-mgr" aria-label="Your relationship manager">
    <span className="pn-avatar" aria-hidden="true">{initials}</span>
    <div style={{ flex: "1 1 200px" }}><p className="muted" style={{ margin: 0, fontSize: 13 }}>Your relationship manager</p><h2 style={{ margin: "2px 0 0" }}>{m.manager_name}</h2></div>
    <div className="pn-mgr-links">
      {digits && <a className="btn small alt" href={"tel:+" + digits}>Call</a>}
      {digits && <a className="btn small alt" href={"https://wa.me/" + digits} target="_blank" rel="noreferrer">WhatsApp</a>}
      {m.manager_email && <a className="btn small alt" href={"mailto:" + m.manager_email}>Email</a>}
    </div></section>);
}

type Ov = { acting: { access: "view" | "manage" } | null; sharedWithMe: { access: string; owner_id: string; owner_name: string }[]; passportAlerts: { id: string; full_name: string; passport_expiry: string }[]; itineraries: { quote_id: string }[]; member: M; quotes: Q[]; offers: O[]; payments: P[]; paymentsOpen: boolean; error?: string };

export default function MemberDashboard() {
  const s = useSession();
  const [d, setD] = useState<Ov | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState(""); const [dtab, setDtab] = useState("progress"); const [ask, setAsk] = useState("");
  const load = useCallback(async () => {
    if (s.state !== "in") return;
    const r = await api<Ov>(s.token, "/api/member/overview");
    if (r.ok) setD(r.data); else if (getActingFor()) { setActingFor(""); location.hash = "overview"; location.reload(); } else setErr(r.data.error || "Could not load your dashboard.");
  }, [s]);
  useEffect(() => { load(); }, [load]);
  const nav = useHashRoute(["overview", "requests", "payments", "documents", "profile", "preferences", "privacy", "help"], "overview");
  useEffect(() => { setDtab("progress"); }, [nav.arg]);

  if (s.state !== "in") return <PanelFrame><SignInGate s={s} path="/dashboard" what="your member area" /></PanelFrame>;
  if (err) return <PanelFrame><p className="err">{err}</p><p><a className="link" href="/">Back to the website</a></p></PanelFrame>;
  if (!d) return <PanelFrame><p className="muted">Loading your member area…</p></PanelFrame>;
  const m = d.member; const active = m.status === "active";
  async function respond(id: string, decision: "accept" | "decline") {
    setMsg(""); const r = await api(s.token, `/api/member/offers/${id}`, { method: "POST", body: JSON.stringify({ decision }) });
    setMsg(r.ok ? (decision === "accept" ? "Offer accepted. Your broker will send the payment request." : "Offer declined.") : r.data.error || "Failed."); load();
  }
  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const r = await api(s.token, "/api/member/profile", { method: "PATCH", body: JSON.stringify({ name: f.get("name"), phone: f.get("phone"), company: f.get("company") }) });
    setMsg(r.ok ? "Your details were saved." : r.data.error || "Failed."); load();
  }
  const offersFor = (id: string) => d.offers.filter(o => o.quote_id === id), paysFor = (id: string) => d.payments.filter(p => p.quote_id === id);
  const waiting = d.offers.filter(o => o.status === "sent");
  const dueNow = d.payments.filter(p => p.status !== "paid" && p.status !== "refunded" && p.status !== "failed");
  const view = !!d.acting; const canMsg = d.acting?.access === "manage";
  const items: NavItem[] = [
    { id: "overview", label: "Overview", icon: "overview" },
    { id: "requests", label: "My flight requests", icon: "requests", badge: waiting.length + dueNow.length },
    { id: "payments", label: "Payments", icon: "payments", badge: dueNow.length },
    { id: "documents", label: "My documents", icon: "file" },
    { id: "profile", label: "My details", icon: "profile" },
    { id: "preferences", label: "Preferences and routes", icon: "legs" },
    { id: "privacy", label: "Privacy and security", icon: "activity" },
    { id: "help", label: "Help and contact", icon: "help" },
  ].filter(i => !view || ["overview", "requests", "payments", "documents", "help"].includes(i.id)) as NavItem[];
  const quote = nav.id === "requests" && nav.arg ? d.quotes.find(q => q.id === nav.arg) : undefined;
  const heading = nav.id === "requests" ? (quote ? routeText(quote.legs) : "My flight requests") : nav.id === "profile" ? "My details" : nav.id === "documents" ? "My documents" : nav.id === "payments" ? "Payments" : nav.id === "preferences" ? "Preferences and routes" : nav.id === "privacy" ? "Privacy and security" : nav.id === "help" ? "Help and contact" : "Overview";
  const sub = nav.id === "overview" ? (m.name ? `Welcome, ${m.name}` : "Welcome") : nav.id === "requests" ? (quote ? `Request ${quote.id}` : "Every trip you asked us about, with offers, payments and messages.") : undefined;
  const reqCard = (q: Q) => { const o = offersFor(q.id), act = o.filter(x => x.status === "sent").length; return (
    <button key={q.id} className="pn-req" onClick={() => nav.go("requests", q.id)}>
      <span style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}><b>{routeText(q.legs)}</b><span className={pillClass(q.status)}>{label(q.status)}</span></span>
      <span className="meta"><span>{q.legs[0]?.date ? day(q.legs[0].date) : ""}</span>{q.pax ? <span>{q.pax} passengers</span> : null}{q.category ? <span>{q.category}</span> : null}<span>Request {q.id}</span></span>
      {act > 0 && <span className="pill warn" style={{ width: "max-content" }}>{act === 1 ? "1 offer is waiting for your decision" : `${act} offers are waiting for your decision`}</span>}
    </button>); };
  const attn = [
    ...waiting.map(o => ({ k: o.id, label: view ? `Offer waiting for a decision: ${o.aircraft} (${money(o.price_minor, o.currency)})` : `Decide on the ${o.aircraft} offer (${money(o.price_minor, o.currency)})`, to: o.quote_id, href: "" })),
    ...(d.passportAlerts ?? []).map(t => ({ k: "pp" + t.id, label: `${t.full_name}'s passport expires ${day(t.passport_expiry)}. Renew it before you travel`, to: "", href: "#profile" })),
    ...dueNow.map(p => ({ k: p.id, label: view ? `Payment due: ${label(p.kind)} ${money(p.amount_minor, p.currency)}` : `Pay the ${label(p.kind)} payment of ${money(p.amount_minor, p.currency)}`, to: "", href: view ? "#payments" : `/pay/${p.id}` })),
  ];

  return (<PanelShell panel="Member area" items={items} active={nav.id} user={view ? (s.user?.email ?? m.email) : m.email} badge={view ? (canMsg ? "assistant" : "view only") : m.status === "pending" ? "under review" : m.status} onSignOut={() => signOut(s.token)}
    heading={heading} sub={sub} notice={msg} onNoticeClear={() => setMsg("")}
    actions={view ? undefined : <Link href="/#book" className="btn small"><span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><Icon name="plus" size={16} />Request a flight</span></Link>}>

    {view && <p className="note" role="status" style={{ marginTop: 0, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}><span>You are viewing <b>{m.name || m.email}</b>'s account. {canMsg ? "You can read everything and message their broker." : "This is view only."}</span><button className="btn small alt" onClick={() => { setActingFor(""); location.hash = "overview"; location.reload(); }}>Back to my account</button></p>}
    {!view && (d.sharedWithMe ?? []).length > 0 && <section className="pn-card"><h2>Accounts shared with you</h2><p className="muted">People who gave you access to follow their trips.</p><p style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: 0 }}>{d.sharedWithMe.map(o => <button key={o.owner_id} className="btn small alt" onClick={() => { setActingFor(o.owner_id); location.hash = "overview"; location.reload(); }}>View {o.owner_name}</button>)}</p></section>}
    {!view && m.status === "pending" && <p className="note" style={{ marginTop: 0 }}>Thank you for joining. We review every new member before offers and payments are shown here. You can already see your requests, and your broker will be in touch.</p>}
    {m.status === "suspended" && <p className="note err" style={{ marginTop: 0 }}>This membership is suspended. Please contact us.</p>}

    {nav.id === "overview" && <div className="pn-section">
      {m.manager_name && <Manager m={m} />}
      <div className="pn-grid">
        <section className="pn-card"><h2>{view ? "Waiting on the account holder" : "Needs your action"}</h2><p className="muted">{view ? "Offers and payments that are still open." : "Offers to decide on and payments to make."}</p>
          {attn.length ? <ul className="pn-attn">{attn.map(a => <li key={a.k}>{a.href ? <Link href={a.href}><b>!</b><span>{a.label}</span><span className="go" aria-hidden="true">→</span></Link> : <button onClick={() => nav.go("requests", a.to)}><b>!</b><span>{a.label}</span><span className="go" aria-hidden="true">→</span></button>}</li>)}</ul> : <p className="pn-ok">✓ Nothing needs your action right now.</p>}</section>
        <section className="pn-card"><h2>Your trips at a glance</h2><p className="muted">All your requests with us.</p>
          <div className="kpi"><div><b>{d.quotes.length}</b><span>flight requests</span></div><div><b>{d.offers.length}</b><span>offers received</span></div><div><b>{d.quotes.filter(q => BOOKED.includes(q.status)).length}</b><span>trips confirmed</span></div></div></section>
      </div>
      <section className="pn-card"><h2>Recent requests</h2><p className="muted">Open one to see its progress, offers, passengers and messages.</p>
        {d.quotes.length === 0 ? <div className="pn-empty"><h3>No flight requests yet</h3><p>Tell us where and when you want to fly. A broker replies with options and all-in prices.</p><Link href="/#book" className="btn">Request a flight</Link></div> :
          <div className="pn-rows">{d.quotes.slice(0, 3).map(reqCard)}{d.quotes.length > 3 && <a className="link" href="#requests">See all {d.quotes.length} requests →</a>}</div>}</section>
    </div>}

    {nav.id === "requests" && !nav.arg && <div className="pn-section">
      {d.quotes.length === 0 ? <div className="pn-empty"><h3>No flight requests yet</h3><p>Tell us where and when you want to fly. A broker replies with options and all-in prices.</p><Link href="/#book" className="btn">Request a flight</Link></div> :
        <div className="pn-rows">{d.quotes.map(reqCard)}</div>}
    </div>}

    {nav.id === "requests" && nav.arg && !quote && <div className="pn-empty"><h3>We could not find that request</h3><p>It may belong to another account.</p><a className="btn" href="#requests">Back to my requests</a></div>}

    {nav.id === "requests" && quote && (() => { const offers = offersFor(quote.id), pays = paysFor(quote.id); const booked = BOOKED.includes(quote.status) || offers.some(o => o.status === "accepted"); return (<div className="pn-section">
      <p style={{ margin: 0 }}><a className="pn-back" href="#requests"><Icon name="back" size={18} />All requests</a></p>
      <div className="pn-card"><div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <div><span className={pillClass(quote.status)}>{label(quote.status)}</span> <span className="muted" style={{ marginLeft: 8 }}>{quote.legs.map(l => `${l.from} → ${l.to} on ${day(l.date)}`).join(" · ")}{quote.pax ? ` · ${quote.pax} passengers` : ""}{quote.category ? ` · ${quote.category}` : ""}</span></div>
        <span className="muted" style={{ fontSize: 14 }}>Requested {day(quote.created_at)}</span></div>
        <Timeline q={quote} offers={offers} pays={pays} /></div>
      <div className="pn-tabs" role="tablist" aria-label="Request sections">{[["progress", "Offers and payments"], ["trip", "Trip itinerary"], ["extras", "Extras"], ["passengers", "Passengers"], ["messages", "Messages"]].filter(([id]) => !view || ["progress", "trip", "messages"].includes(id)).map(([id, t]) => <button key={id} role="tab" aria-selected={dtab === id} onClick={() => setDtab(id)}>{t}</button>)}</div>

      {dtab === "progress" && <div className="pn-section">
        {offers.length === 0 && <div className="pn-empty"><h3>No offer yet</h3><p>{active ? "Your broker is preparing options. You will get an email when an offer is ready." : "Offers appear here once your membership is approved."}</p></div>}
        {offers.length > 1 && <section className="pn-card"><h2>Compare your offers</h2><p className="muted">Side by side, so you can choose with confidence.</p><div className="tblwrap"><table className="tbl pn-compare"><thead><tr><th /> {offers.map(o => <th key={o.id}>{o.aircraft}</th>)}</tr></thead><tbody>
          <tr><th scope="row">Operator</th>{offers.map(o => <td key={o.id}>{o.operator}</td>)}</tr>
          <tr><th scope="row">All-in price</th>{offers.map(o => <td key={o.id}><b>{money(o.price_minor, o.currency)}</b></td>)}</tr>
          <tr><th scope="row">To confirm</th>{offers.map(o => <td key={o.id}>{o.deposit_pct === 100 ? "Full payment" : `${o.deposit_pct}% deposit`}</td>)}</tr>
          <tr><th scope="row">Valid until</th>{offers.map(o => <td key={o.id}>{o.valid_until ? day(o.valid_until) : "—"}</td>)}</tr>
          <tr><th scope="row">Operator checked</th>{offers.map(o => <td key={o.id}>{o.operator_check ? <span className="pill ok">verified</span> : <span className="muted">not shown</span>}</td>)}</tr>
          <tr><th scope="row">Cancellation</th>{offers.map(o => <td key={o.id}>{o.cancellation_terms}</td>)}</tr>
          <tr><th scope="row">Status</th>{offers.map(o => <td key={o.id}><span className={pillClass(o.status)}>{o.status}</span></td>)}</tr>
        </tbody></table></div></section>}
        {offers.map(o => (<div key={o.id} className="pn-card">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}><h2 style={{ margin: 0 }}>{o.aircraft} · {money(o.price_minor, o.currency)} <span className={pillClass(o.status)}>{o.status}</span></h2>
            <a className="link" href={`/doc/offer/${o.id}`} target="_blank" rel="noreferrer">Quotation (print or PDF)</a></div>
          <div className="offer" style={{ background: "transparent", border: 0, padding: 0 }}><dl><dt>Operator</dt><dd>{o.operator}</dd>
            {o.valid_until && <><dt>Valid until</dt><dd>{day(o.valid_until)}</dd></>}
            {o.inclusions && <><dt>Included</dt><dd>{o.inclusions}</dd></>}
            {o.exclusions && <><dt>Not included</dt><dd>{o.exclusions}</dd></>}
            <dt>Payment terms</dt><dd>{o.deposit_pct === 100 ? "Paid in full when you confirm." : `${o.deposit_pct}% deposit (${money(Math.round(o.price_minor * o.deposit_pct / 100), o.currency)}) to confirm, balance ${money(o.price_minor - Math.round(o.price_minor * o.deposit_pct / 100), o.currency)} due ${o.balance_due_days} days before departure.`}</dd>
            <dt>Cancellation</dt><dd>{o.cancellation_terms}</dd>
            {o.operator_check && <><dt>Operator checks</dt><dd><span className="pill ok">verified by Baalvion Jets</span> Air operator certificate valid until {day(o.operator_check.aoc_expiry)}, insurance valid until {day(o.operator_check.insurance_expiry)}{o.operator_check.safety_rating ? `, safety rating: ${o.operator_check.safety_rating}` : ""}{o.operator_check.safety_checked_on ? ` (checked ${day(o.operator_check.safety_checked_on)})` : ""}.</dd></>}</dl></div>
          {o.status === "sent" && !view && <p style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: 0 }}><button className="btn small" onClick={() => respond(o.id, "accept")}>Accept offer</button><button className="btn small alt" onClick={() => respond(o.id, "decline")}>Decline</button><button className="btn small alt" onClick={() => { setAsk(`About the ${o.aircraft} offer (${money(o.price_minor, o.currency)}): `); setDtab("messages"); }}>Ask a question about this offer</button></p>}
        </div>))}
        {pays.length > 0 && <div className="pn-card"><h2>Payments</h2><p className="muted">You pay directly through our payment partner. We never see your card details.</p>
          {pays.map(p => (<p key={p.id} style={{ margin: "8px 0", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}><span>{label(p.kind)} payment {money(p.amount_minor, p.currency)}</span> <span className={pillClass(p.status)}>{p.status}</span>
            {p.status !== "paid" && p.status !== "refunded" && !view && <Link className="btn small" href={`/pay/${p.id}`}>Review and pay</Link>}
            {(p.status === "paid" || p.status === "refunded") && <a className="link" href={`/doc/receipt/${p.id}`} target="_blank" rel="noreferrer">Receipt (print or PDF)</a>}</p>))}</div>}
      </div>}

      {dtab === "trip" && <section className="pn-card"><h2>Trip itinerary</h2>{active ? <Itinerary id={quote.id} token={s.token} /> : <p className="muted" style={{ margin: 0 }}>Itineraries appear here once your membership is approved.</p>}</section>}

      {dtab === "extras" && (active ? <Extras id={quote.id} token={s.token} booked={booked} completed={quote.status === "completed"} onDone={setMsg} /> : <section className="pn-card"><p className="muted" style={{ margin: 0 }}>Extras are available once your membership is approved.</p></section>)}

      {dtab === "passengers" && <section className="pn-card"><h2>Passengers</h2>
        {booked && active ? <Passengers id={quote.id} token={s.token} /> : <p className="muted" style={{ margin: 0 }}>You can add passenger details after you accept an offer. Operators and authorities need them before the flight.</p>}</section>}

      {dtab === "messages" && <section className="pn-card"><h2>Messages with your broker</h2><p className="muted">Ask a question or share a detail about this trip. We reply here and email you when we do.</p><Messages id={quote.id} token={s.token} prefill={ask} readOnly={view && !canMsg} /></section>}
    </div>); })()}

    {nav.id === "preferences" && <Preferences token={s.token} name={m.name} email={m.email} phone={m.phone} onDone={setMsg} onRequested={() => { load(); nav.go("requests"); }} />}

    {nav.id === "privacy" && <Privacy token={s.token} onDone={setMsg} />}

    {nav.id === "payments" && <div className="pn-section">{(() => {
      if (!active) return <div className="pn-empty"><h3>Payments appear after approval</h3><p>Payment requests and receipts are shown here once your membership is approved.</p></div>;
      if (!d.payments.length) return <div className="pn-empty"><h3>No payments yet</h3><p>When you accept an offer, your broker sends a payment request. It appears here, with its receipt after you pay.</p></div>;
      const totals = new Map<string, number>(); d.payments.filter(p => p.status === "paid").forEach(p => totals.set(p.currency, (totals.get(p.currency) ?? 0) + p.amount_minor));
      const qOf = (id: string) => d.quotes.find(q => q.id === id);
      return <><section className="pn-card"><h2>Paid so far</h2>{totals.size ? <div className="kpi">{Array.from(totals).map(([c, n]) => <div key={c}><b>{money(n, c)}</b><span>paid in {c}</span></div>)}</div> : <p className="muted">Nothing paid yet.</p>}</section>
        <section className="pn-card"><h2>Payment history</h2><p className="muted">You pay directly through our payment partner. We never see your card details. Refunds show here as refunded.</p><div className="tblwrap"><table className="tbl"><thead><tr><th>Date</th><th>Trip</th><th>Payment</th><th>Amount</th><th>Status</th><th /></tr></thead><tbody>{d.payments.map(p => <tr key={p.id}><td>{p.created_at ? day(p.created_at) : ""}</td><td>{qOf(p.quote_id) ? routeText(qOf(p.quote_id)!.legs) : p.quote_id}<br /><span className="muted">{p.quote_id}</span></td><td>{label(p.kind)}</td><td>{money(p.amount_minor, p.currency)}</td><td><span className={pillClass(p.status)}>{p.status}</span></td>
          <td>{p.status === "paid" || p.status === "refunded" ? <a className="link" href={`/doc/receipt/${p.id}`} target="_blank" rel="noreferrer">Receipt</a> : p.status !== "failed" && !view ? <Link className="link" href={`/pay/${p.id}`}>Pay now</Link> : null}</td></tr>)}</tbody></table></div></section></>;
    })()}</div>}

    {nav.id === "documents" && <div className="pn-section">{(() => {
      const rows = [
        ...d.offers.map(o => ({ k: "o" + o.id, at: o.created_at, title: `Quotation · ${o.aircraft} · ${money(o.price_minor, o.currency)}`, req: o.quote_id, href: `/doc/offer/${o.id}`, ext: true })),
        ...d.payments.filter(p => p.status === "paid" || p.status === "refunded").map(p => ({ k: "p" + p.id, at: p.created_at ?? "", title: `Receipt · ${label(p.kind)} payment ${money(p.amount_minor, p.currency)}`, req: p.quote_id, href: `/doc/receipt/${p.id}`, ext: true })),
        ...(d.itineraries ?? []).map(i => ({ k: "i" + i.quote_id, at: "", title: "Trip itinerary", req: i.quote_id, href: `#requests/${i.quote_id}`, ext: false })),
      ].sort((a, b) => b.at.localeCompare(a.at));
      if (!active) return <div className="pn-empty"><h3>Documents appear after approval</h3><p>Quotations, receipts and itineraries are shown here once your membership is approved.</p></div>;
      if (!rows.length) return <div className="pn-empty"><h3>No documents yet</h3><p>Your quotations, receipts and trip itineraries will be listed here, ready to print or save as PDF.</p></div>;
      const qOf = (id: string) => d.quotes.find(q => q.id === id);
      return <section className="pn-card"><h2>Everything in one place</h2><p className="muted">Open a document to print it or save it as a PDF.</p><div className="tblwrap"><table className="tbl"><thead><tr><th>Document</th><th>Trip</th><th>Date</th><th /></tr></thead><tbody>{rows.map(r => <tr key={r.k}><td>{r.title}</td><td>{qOf(r.req) ? routeText(qOf(r.req)!.legs) : r.req}<br /><span className="muted">{r.req}</span></td><td>{r.at ? day(r.at) : ""}</td><td>{r.ext ? <a className="link" href={r.href} target="_blank" rel="noreferrer">Open</a> : <a className="link" href={r.href}>Open</a>}</td></tr>)}</tbody></table></div></section>;
    })()}</div>}

    {nav.id === "profile" && <section className="pn-card"><h2>Your details</h2><p className="muted">Your broker uses these to reach you about your trips.</p>
      <form className="fm" onSubmit={saveProfile}>
        <label>Email<input value={m.email} readOnly aria-readonly="true" /></label>
        <label>Name<input name="name" defaultValue={m.name ?? ""} maxLength={100} /></label>
        <label>Phone or WhatsApp<input name="phone" defaultValue={m.phone ?? ""} maxLength={30} /></label>
        <label>Company (optional)<input name="company" defaultValue={m.company ?? ""} maxLength={120} /></label>
        <button className="btn" type="submit">Save my details</button></form></section>}

    {nav.id === "profile" && <section className="pn-card"><h2>People with access to my account</h2><Access token={s.token} onDone={setMsg} /></section>}

    {nav.id === "profile" && <section className="pn-card"><h2>Saved travellers</h2><p className="muted">The people you fly with. Add them to a trip in one click.</p><Travellers token={s.token} onSaved={m => { setMsg(m); load(); }} /></section>}

    {nav.id === "profile" && <section className="pn-card"><h2>Email notifications</h2><p className="muted">Choose which emails you want from us.</p><Notifications token={s.token} onSaved={setMsg} /></section>}

    {nav.id === "help" && <div className="pn-grid">
      <section className="pn-card"><h2>Talk to us</h2><p className="muted">A person answers. Our team works from Mumbai, Visakhapatnam and Hyderabad.</p>
        <ul className="pn-attn"><li><a href={"tel:+" + brand.phoneRaw}><b>☎</b><span>Call {brand.phone}</span></a></li><li><a href={"https://wa.me/" + brand.phoneRaw} target="_blank" rel="noreferrer"><b>✆</b><span>WhatsApp {brand.phone}</span></a></li><li><a href={"mailto:" + brand.email}><b>✉</b><span>{brand.email}</span></a></li></ul></section>
      <section className="pn-card"><h2>How it works</h2><ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}><li>Request a flight from any airport to any airport.</li><li>Your broker sends an offer with the aircraft, operator, all-in price, payment split and cancellation terms.</li><li>Accept the offer, then add your passengers.</li><li>Pay through the payment link we send. You get a receipt here.</li></ol>
        <p style={{ margin: "14px 0 0", fontSize: 14 }}><Link className="link" href="/payments">Payments</Link> · <Link className="link" href="/refunds">Refunds</Link> · <Link className="link" href="/terms">Terms</Link> · <Link className="link" href="/privacy">Privacy</Link></p></section>
    </div>}
  </PanelShell>);
}
