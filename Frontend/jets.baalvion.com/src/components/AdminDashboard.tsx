"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import { useSession, api, signOut } from "@/lib/session";
import SignInGate from "./SignInGate";
import PanelShell, { PanelFrame, type NavItem } from "./panel/PanelShell";
import { useHashRoute } from "./panel/useHashRoute";
import Icon, { type IconName } from "./panel/Icon";
import ItineraryEditor from "./ItineraryEditor";
import ExtrasAdmin from "./ExtrasAdmin";
import { money, day, pillClass, label, route, type Leg } from "./Fmt";

type N = { status: string; n: number };
type Sum = { members: N[]; membersNew7: number; quotes: N[]; quotesNew7: number; series: { day: string; n: number }[]; offers: N[]; payments: { status: string; currency: string; n: number; minor: number }[]; emptyLegs: number; operatorLeads: { id: string; created_at: string; company: string; contact: string; email: string; country: string | null; fleet: string | null }[]; events: { id: number; ts: string; actor: string; action: string; entity: string | null; entity_id: string | null; detail: string | null }[]; config: { paymentsLive: boolean; smtp: boolean; gateway: boolean }; role: string; caps: string[]; followUpsDue: number; awaitingReply: number; operatorExpiries: number; oldestNewAt: string | null; team: string[]; you: string };
type Q = { id: string; created_at: string; name: string; email: string; phone: string | null; status: string; legs: Leg[]; pax: number | null; category: string | null; notes: string | null; assigned_to: string | null; member_id: string | null; follow_up: string | null };
type Note = { id: string; quote_id: string; created_at: string; author: string; body: string };
type Msg = { id: string; created_at: string; side: string; author: string; body: string };
type Op = { id: string; name: string; country: string | null; base_airport: string | null; contact_name: string | null; contact_email: string | null; contact_phone: string | null; aoc_number: string | null; aoc_expiry: string | null; insurance_expiry: string | null; safety_rating: string | null; safety_checked_on: string | null; fleet: string | null; notes: string | null; status: string };
type Pax = { id: string; full_name: string; nationality: string; dob: string; passport_no: string; passport_expiry: string };
type O = { id: string; quote_id: string; operator: string; aircraft: string; price_minor: number; currency: string; status: string; deposit_pct: number };
type P = { id: string; offer_id: string; quote_id: string; kind: string; amount_minor: number; currency: string; provider: string; status: string; created_at: string };
type Mem = { id: string; email: string; name: string | null; phone: string | null; company: string | null; status: string; created_at: string; last_seen: string | null; requests: number; manager_name: string | null; manager_email: string | null; manager_phone: string | null };
type EL = { id: string; from_code: string; from_city: string; to_code: string; to_city: string; depart_date: string; aircraft: string; seats: number | null; status: string };
const STATUSES = ["new", "in_progress", "offered", "accepted", "paid", "completed", "cancelled", "lost"];
const ageText = (iso: string) => { const h = Math.floor((Date.now() - new Date(iso).getTime()) / 36e5); return h < 1 ? "<1 hour" : h < 48 ? `${h} hours` : `${Math.floor(h / 24)} days`; };
const today = () => new Date().toISOString().slice(0, 10);
const count = (a: N[], s?: string) => a.filter(x => !s || x.status === s).reduce((t, x) => t + x.n, 0);

export default function AdminDashboard() {
  const s = useSession();
  const [sum, setSum] = useState<Sum | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [qs, setQs] = useState<{ memberTravel: Record<string, { home_airport: string; aircraft: string; catering: string; notes: string }>; quotes: Q[]; offers: O[]; payments: P[]; notes: Note[]; passengerCounts: { quote_id: string; n: number }[]; messageStats: { quote_id: string; n: number; last_side: string }[] } | null>(null); const [mem, setMem] = useState<Mem[]>([]); const [legs, setLegs] = useState<EL[]>([]);
  const [open, setOpen] = useState(""); const [detail, setDetail] = useState(""); const [pax, setPax] = useState<Record<string, Pax[]>>({});
  const [thread, setThread] = useState<Record<string, Msg[]>>({}); const [ops, setOps] = useState<Op[]>([]); const [editOp, setEditOp] = useState<Op | "new" | null>(null);
  const blankQ = { actor: "", action: "", ref: "", from: "", to: "" };
  const [aq, setAq] = useState(blankQ); const [applied, setApplied] = useState(blankQ); const [audit, setAudit] = useState<Sum["events"]>([]);
  const [team, setTeam] = useState<{ staff: { email: string; role: string; active: number; created_at: string; added_by: string }[]; owners: string[] } | null>(null);
  const [rtab, setRtab] = useState("offers");
  const [fq, setFq] = useState(""); const [fs, setFs] = useState(""); const [fa, setFa] = useState(""); const [due, setDue] = useState(false); const [sort, setSort] = useState("new");
  const call = useCallback(async <T,>(p: string, init?: RequestInit) => api<T>(s.token, p, init), [s.token]);
  const hasCap = (c: string) => !!sum && (sum.caps.includes("*") || sum.caps.includes(c));
  const SECTIONS: { id: string; label: string; icon: IconName; group: string; cap: string; sub: string }[] = [
    { id: "overview", label: "Overview", icon: "overview", group: "Work", cap: "requests.read", sub: "What needs attention, and how the business is doing." },
    { id: "requests", label: "Flight requests", icon: "requests", group: "Work", cap: "requests.read", sub: "Every request, who handles it, offers and messages." },
    { id: "members", label: "Members", icon: "members", group: "Work", cap: "members.manage", sub: "Approve new members and see who is flying with you." },
    { id: "payments", label: "Payments", icon: "payments", group: "Work", cap: "payments.read", sub: "Payment requests, status and receipts." },
    { id: "empty-legs", label: "Empty legs", icon: "legs", group: "Fleet", cap: "requests.read", sub: "Real empty legs that operators have told you about." },
    { id: "operators", label: "Operator register", icon: "operators", group: "Fleet", cap: "requests.read", sub: "Licences, insurance and safety reviews." },
    { id: "enquiries", label: "Operator enquiries", icon: "enquiries", group: "Fleet", cap: "requests.read", sub: "Operators who asked to work with you." },
    { id: "activity", label: "Activity log", icon: "activity", group: "Admin", cap: "audit.read", sub: "Who did what, with filters and CSV download." },
    { id: "team", label: "Team", icon: "team", group: "Admin", cap: "team.manage", sub: "Give staff a role, or switch them off." },
  ];
  const allowed = SECTIONS.filter(x => hasCap(x.cap));
  const nav = useHashRoute(allowed.length ? allowed.map(x => x.id) : ["overview"], "overview");
  const tab = nav.id;
  useEffect(() => { setRtab("offers"); setOpen(""); }, [nav.arg]);
  useEffect(() => {
    if (tab !== "requests" || !nav.arg || rtab !== "messages" || s.state !== "in") return;
    call<{ messages: Msg[] }>(`/api/admin/quotes/${nav.arg}/messages`).then(r => r.ok && setThread(t => ({ ...t, [nav.arg]: r.data.messages })));
  }, [tab, nav.arg, rtab, s.state, call]);
  const load = useCallback(async () => {
    if (s.state !== "in") return;
    const a = await call<Sum>("/api/admin/summary");
    if (!a.ok) { setErr(a.status === 403 ? "This account does not have access to the Baalvion Jets admin dashboard. Ask an owner to add you under Team." : a.data.error || "Could not load."); return; }
    setSum(a.data);
    const has = (cap: string) => a.data.caps.includes("*") || a.data.caps.includes(cap);
    const none = { ok: false, data: {} } as { ok: boolean; data: never };
    const [b, c, d, e] = await Promise.all([call<{ memberTravel: Record<string, { home_airport: string; aircraft: string; catering: string; notes: string }>; quotes: Q[]; offers: O[]; payments: P[]; notes: Note[]; passengerCounts: { quote_id: string; n: number }[]; messageStats: { quote_id: string; n: number; last_side: string }[] }>("/api/admin/quotes"), has("members.manage") ? call<{ members: Mem[] }>("/api/admin/members") : none, call<{ legs: EL[] }>("/api/admin/empty-legs"), call<{ operators: Op[] }>("/api/admin/operators")]);
    if (b.ok) setQs(b.data); if (c.ok) setMem((c.data as { members: Mem[] }).members); if (d.ok) setLegs(d.data.legs); if (e.ok) setOps(e.data.operators);
  }, [s.state, call]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (tab !== "activity" || s.state !== "in") return;
    const p = new URLSearchParams(Object.entries(applied).filter(([, v]) => v)); p.set("limit", "300");
    api<{ events: Sum["events"] }>(s.token, "/api/admin/audit?" + p).then(r => r.ok && setAudit(r.data.events));
  }, [tab, applied, s.state, s.token]);
  useEffect(() => {
    if (tab !== "team" || s.state !== "in") return;
    api<{ staff: NonNullable<typeof team>["staff"]; owners: string[] }>(s.token, "/api/admin/team").then(r => r.ok && setTeam(r.data));
  }, [tab, s.state, s.token, msg]);

  if (s.state !== "in") return <PanelFrame><SignInGate s={s} path="/admin" what="the admin dashboard" /></PanelFrame>;
  if (err) return <PanelFrame><p className="err">{err}</p><p><a className="link" href="/">Back to the website</a></p></PanelFrame>;
  if (!sum || !qs) return <PanelFrame><p className="muted">Loading your dashboard…</p></PanelFrame>;
  const act = async (p: string, method: string, body?: unknown, ok = "Saved.") => { const r = await call(p, { method, body: body ? JSON.stringify(body) : undefined }); setMsg(r.ok ? ok : r.data.error || "Failed."); await load(); return r.ok; };
  const can = (c: string) => sum.caps.includes("*") || sum.caps.includes(c);
  const paid = sum.payments.filter(p => p.status === "paid");
  const max = Math.max(1, ...sum.series.map(x => x.n));
  const conv = count(sum.quotes) ? Math.round(((count(sum.quotes, "accepted") + count(sum.quotes, "paid") + count(sum.quotes, "completed")) / count(sum.quotes)) * 100) : 0;

  async function makeOffer(e: React.FormEvent<HTMLFormElement>, qid: string) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget));
    if (await act(`/api/admin/quotes/${qid}/offers`, "POST", f, "Offer created and the client emailed.")) setOpen("");
  }
  const newReq = count(sum.quotes, "new"), pend = count(sum.members, "pending");
  const needPay = can("payments.request") ? qs.offers.filter(o => o.status === "accepted" && !qs.payments.some(p => p.offer_id === o.id)).length : 0;
  const clearReq = () => { setFq(""); setFs(""); setFa(""); setDue(false); };
  const attn: { n: number; label: string; to: string; apply: () => void }[] = [
    { n: newReq, label: newReq === 1 ? "new request has not been handled" : "new requests have not been handled", to: "requests", apply: () => { clearReq(); setFs("new"); } },
    { n: sum.awaitingReply, label: sum.awaitingReply === 1 ? "client message is waiting for a reply" : "client messages are waiting for a reply", to: "requests", apply: clearReq },
    { n: sum.followUpsDue, label: sum.followUpsDue === 1 ? "follow-up is due today or overdue" : "follow-ups are due today or overdue", to: "requests", apply: () => { clearReq(); setDue(true); } },
    ...(can("members.manage") ? [{ n: pend, label: pend === 1 ? "new member is waiting for approval" : "new members are waiting for approval", to: "members", apply: () => {} }] : []),
    { n: needPay, label: needPay === 1 ? "accepted offer has no payment request yet" : "accepted offers have no payment request yet", to: "requests", apply: () => { clearReq(); setFs("accepted"); } },
    { n: sum.operatorExpiries, label: sum.operatorExpiries === 1 ? "operator licence or insurance expires within 60 days" : "operator licences or insurance expire within 60 days", to: "operators", apply: () => {} },
  ].filter(x => x.n > 0);
  const badges: Record<string, number> = { requests: newReq + sum.awaitingReply, members: pend, operators: sum.operatorExpiries };
  const items: NavItem[] = allowed.map(x => ({ id: x.id, label: x.label, icon: x.icon, group: x.group, badge: badges[x.id] }));
  const cur = allowed.find(x => x.id === tab) ?? allowed[0];
  return (<PanelShell panel="Admin" items={items} active={cur.id} user={sum.you} badge={sum.role === "admin" ? "owner" : sum.role} onSignOut={() => signOut(s.token)}
    heading={cur.label} sub={cur.sub} notice={msg} onNoticeClear={() => setMsg("")}>
    {tab === "overview" && <div className="pn-section">
      <div className="pn-grid">
        <section className="pn-card"><h2>Needs your attention</h2><p className="muted">Pick one to go straight to the work.</p>
          {attn.length ? <ul className="pn-attn">{attn.map(x => <li key={x.label}><a href={"#" + x.to} onClick={x.apply}><b>{x.n}</b><span>{x.label}</span><span className="go" aria-hidden="true">→</span></a></li>)}</ul> : <p className="pn-ok">✓ All caught up. Nothing is waiting for you.</p>}</section>
        <section className="pn-card"><h2>What is switched on</h2><p className="muted">The state of this site right now.</p>
          <div className="pn-chips"><span className={"pn-chip" + (sum.config.paymentsLive ? "" : " off")}><i />Payments {sum.config.paymentsLive ? "live" : "off"}</span>
            <span className={"pn-chip" + (sum.config.gateway ? "" : " off")}><i />Payment gateway {sum.config.gateway ? "connected" : "not configured"}</span>
            <span className={"pn-chip" + (sum.config.smtp ? "" : " off")}><i />Email {sum.config.smtp ? "on" : "off"}</span></div>
          {!sum.config.paymentsLive && <p className="muted" style={{ margin: "14px 0 0", fontSize: 14 }}>Payment links cannot be paid until live provider keys are confirmed.</p>}
          {!sum.config.smtp && <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>Email is not configured, so alerts are only saved.</p>}</section>
      </div>
    <div className="kpi">
        <div><b>{count(sum.members)}</b><span>members ({count(sum.members, "pending")} waiting for approval, +{sum.membersNew7} this week)</span></div>
        <div><b>{count(sum.quotes)}</b><span>flight requests (+{sum.quotesNew7} this week)</span></div>
        <div><b>{count(sum.offers)}</b><span>offers sent ({count(sum.offers, "accepted")} accepted)</span></div>
        <div><b>{conv}%</b><span>requests that became bookings</span></div>
        {can("payments.read") && <div><b style={{ fontSize: "clamp(16px, 1.7vw, 22px)" }}>{paid.length ? paid.map(p => <span key={p.currency} style={{ display: "block", whiteSpace: "nowrap" }}>{money(p.minor, p.currency)}</span>) : "0"}</b><span>collected through the site</span></div>}
      </div>
  
      <section className="pn-card"><h2>Requests per day</h2><p className="muted">The last 14 days.</p>
        <div className="bars" role="img" aria-label="Requests per day">{sum.series.length ? sum.series.map(x => <i key={x.day} title={`${x.day}: ${x.n}`} style={{ height: `${(x.n / max) * 100}%` }} />) : <span className="muted">No requests yet.</span>}</div></section>
    </div>}

    {tab === "requests" && (() => {
      const isDue = (q: Q) => !!q.follow_up && q.follow_up <= today() && ["new", "in_progress", "offered"].includes(q.status);
      const sel = nav.arg ? qs.quotes.find(q => q.id === nav.arg) : undefined;
      if (nav.arg) {
        if (!sel) return <div className="pn-empty"><h3>Request not found</h3><p>It may have been removed.</p><a className="btn" href="#requests">Back to requests</a></div>;
        const q = sel; const offers = qs.offers.filter(o => o.quote_id === q.id), notes = qs.notes.filter(n => n.quote_id === q.id), pays = qs.payments.filter(p => p.quote_id === q.id);
        const pn = qs.passengerCounts.find(p => p.quote_id === q.id)?.n ?? 0, ms = qs.messageStats.find(m => m.quote_id === q.id), w = can("requests.write");
        const tabs: [string, string][] = [["offers", `Offers and payments (${offers.length})`], ...(w ? [["messages", `Messages (${ms?.n ?? 0})`], ["notes", `Notes (${notes.length})`]] as [string, string][] : []), ...(can("passengers.read") ? [["passengers", `Passengers (${pn})`]] as [string, string][] : []), ["trip", "Trip itinerary"], ["extras", "Extras and feedback"]];
        return (<div className="pn-section">
          <p style={{ margin: 0 }}><a className="pn-back" href="#requests"><Icon name="back" size={18} />All requests</a></p>
          <section className="pn-card">
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "space-between" }}>
              <div><h2 style={{ marginBottom: 2 }}>{q.name} {q.member_id && <span className="pill ok">member</span>} {ms?.last_side === "client" && <span className="pill warn">awaiting reply</span>}</h2>
                <p className="muted" style={{ margin: 0 }}>{q.email ? <a className="link" href={"mailto:" + q.email}>{q.email}</a> : "no email"}{q.phone ? <> · <a className="link" href={"tel:" + q.phone}>{q.phone}</a></> : null}</p></div>
              <div style={{ textAlign: "right" }}><b>{q.id}</b><br /><span className="muted">Requested {day(q.created_at)}</span></div></div>
            <p style={{ margin: "14px 0 4px", fontSize: 18 }}>{q.legs.map(l => `${l.from} → ${l.to} on ${day(l.date)}`).join("  ·  ")}</p>
            <p className="muted" style={{ margin: 0 }}>{[q.pax ? `${q.pax} passengers` : "", q.category || ""].filter(Boolean).join(" · ")}{q.notes ? ` · “${q.notes}”` : ""}</p>
            {q.member_id && qs.memberTravel[q.member_id] && (() => { const t = qs.memberTravel[q.member_id!]; return <p className="pn-pref"><b>How this client likes to fly:</b> {[t.home_airport && `home airport ${t.home_airport}`, t.aircraft && `prefers ${t.aircraft}`, t.catering && `catering: ${t.catering}`, t.notes].filter(Boolean).join(" · ")}</p>; })()}
            <div className="pn-ctl">
              <label>Status<select aria-label="Status" disabled={!w} value={q.status} onChange={e => act(`/api/admin/quotes/${q.id}`, "PATCH", { status: e.target.value }, "Status updated.")}>{STATUSES.map(x => <option key={x} value={x}>{label(x)}</option>)}</select></label>
              <label>Handled by<select aria-label="Owner" disabled={!w} value={q.assigned_to ?? ""} onChange={e => act(`/api/admin/quotes/${q.id}`, "PATCH", { assigned_to: e.target.value }, "Owner updated.")}><option value="">Unassigned</option>{Array.from(new Set([...sum.team, ...(q.assigned_to ? [q.assigned_to] : [])])).map(t => <option key={t} value={t}>{t}</option>)}</select></label>
              <label>Follow up on {isDue(q) && <span className="pill warn">due</span>}<input type="date" aria-label="Follow-up date" disabled={!w} defaultValue={q.follow_up ?? ""} onBlur={e => e.target.value !== (q.follow_up ?? "") && act(`/api/admin/quotes/${q.id}`, "PATCH", { follow_up: e.target.value }, "Follow-up date saved.")} /></label></div>
          </section>
          <div className="pn-tabs" role="tablist" aria-label="Request sections">{tabs.map(([id, t]) => <button key={id} role="tab" aria-selected={rtab === id} onClick={() => setRtab(id)}>{t}</button>)}</div>

          {rtab === "offers" && <div className="pn-section">
            {offers.length === 0 && <div className="pn-empty"><h3>No offer sent yet</h3><p>{can("offers.create") ? "Make an offer with the aircraft, operator, all-in price and terms." : "No offer has been sent for this request."}</p></div>}
            {offers.map(o => (<section key={o.id} className="pn-card">
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}><h2 style={{ margin: 0 }}>{o.aircraft} · {money(o.price_minor, o.currency)} <span className={pillClass(o.status)}>{o.status}</span></h2><a className="link" href={`/doc/offer/${o.id}`} target="_blank" rel="noreferrer">Quotation (print or PDF)</a></div>
              <p className="muted" style={{ margin: "6px 0 0" }}>Operator {o.operator} · {o.deposit_pct === 100 ? "paid in full" : `${o.deposit_pct}% deposit`}</p>
              {o.status === "accepted" && can("payments.request") && <form onSubmit={e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); act(`/api/admin/offers/${o.id}/payment`, "POST", f, "Payment request created and the client emailed."); }} className="pn-ctl" style={{ marginTop: 14 }}>
                <label>Payment type<select name="kind">{o.deposit_pct < 100 ? <><option value="deposit">deposit</option><option value="balance">balance</option></> : null}<option value="full">full</option></select></label>
                <label>Provider<select name="provider"><option>razorpay</option><option>cashfree</option><option>payu</option><option>stripe</option><option>paypal</option></select></label>
                <div style={{ alignSelf: "end" }}><button className="btn small" type="submit">Request payment</button></div></form>}
            </section>))}
            {can("offers.create") && <section className="pn-card"><div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}><h2 style={{ margin: 0 }}>New offer</h2><button className="btn small alt" onClick={() => setOpen(open === q.id ? "" : q.id)}>{open === q.id ? "Close the form" : "Make an offer"}</button></div>
              {open === q.id && <form className="fm" style={{ marginTop: 14 }} onSubmit={e => makeOffer(e, q.id)}>
                <label>Operator<input name="operator" required maxLength={120} /></label><label>Aircraft<input name="aircraft" required maxLength={120} placeholder="e.g. Challenger 350" /></label>
                <div className="row"><label>All-in price<input name="price" type="number" min="1" step="0.01" required /></label><label>Currency<input name="currency" defaultValue="INR" maxLength={3} required /></label></div>
                <div className="row"><label>Deposit % to confirm<input name="deposit_pct" type="number" min="1" max="100" defaultValue="100" /></label><label>Balance due (days before departure)<input name="balance_due_days" type="number" min="0" max="90" defaultValue="0" /></label></div>
                <label>Offer valid until<input name="valid_until" type="date" /></label>
                <label>Included<textarea name="inclusions" rows={2} maxLength={1500} /></label><label>Not included<textarea name="exclusions" rows={2} maxLength={1500} /></label>
                <label>Cancellation terms (from the operator contract)<textarea name="cancellation_terms" rows={3} required maxLength={2000} /></label>
                <button className="btn" type="submit">Send offer to the client</button></form>}</section>}
            {pays.length > 0 && <section className="pn-card"><h2>Payments for this request</h2><div className="tblwrap" style={{ marginTop: 10 }}><table className="tbl"><thead><tr><th>Payment</th><th>Type</th><th>Amount</th><th>Provider</th><th>Status</th></tr></thead><tbody>
              {pays.map(p => <tr key={p.id}><td>{p.id}</td><td>{p.kind}</td><td>{money(p.amount_minor, p.currency)}</td><td>{p.provider}</td><td><span className={pillClass(p.status)}>{p.status}</span>{(p.status === "paid" || p.status === "refunded") && <> <a className="link" href={`/doc/receipt/${p.id}`} target="_blank" rel="noreferrer">receipt</a></>}</td></tr>)}</tbody></table></div></section>}
          </div>}

          {rtab === "messages" && w && <section className="pn-card"><h2>Messages with the client</h2><p className="muted">The client reads and replies in their member area. They get an email when you write.</p>
            {(thread[q.id] ?? []).length === 0 && <p className="muted">No messages yet.</p>}
            {(thread[q.id] ?? []).map(m => <p key={m.id} className={"pn-bubble" + (m.side === "staff" ? " mine" : "")}><span className="muted">{m.side === "client" ? "Client" : m.author} · {new Date(m.created_at).toLocaleString("en-GB")}</span><br />{m.body}</p>)}
            <form onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; const body = String(new FormData(form).get("body") || ""); if (await act(`/api/admin/quotes/${q.id}/messages`, "POST", { body }, "Message sent. The client was emailed to read it.")) { form.reset(); const r = await call<{ messages: Msg[] }>(`/api/admin/quotes/${q.id}/messages`); if (r.ok) setThread(t => ({ ...t, [q.id]: r.data.messages })); } }} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
              <input name="body" aria-label="Reply to the client" placeholder="Write a reply to the client" maxLength={2000} style={{ flex: "1 1 320px" }} required /><button className="btn small" type="submit">Send reply</button></form></section>}

          {rtab === "notes" && w && <section className="pn-card"><h2>Internal notes</h2><p className="muted">Only your team sees these. The client never does.</p>
            {notes.length === 0 && <p className="muted">No notes yet.</p>}
            {notes.map(n => <p key={n.id} style={{ margin: "8px 0" }}><span className="muted">{new Date(n.created_at).toLocaleString("en-GB")} · {n.author}</span><br />{n.body}</p>)}
            <form onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; const body = String(new FormData(form).get("body") || ""); if (await act(`/api/admin/quotes/${q.id}/notes`, "POST", { body }, "Note added.")) form.reset(); }} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
              <input name="body" aria-label="New note" placeholder="Add a note, for example what the client asked for on the phone" maxLength={2000} style={{ flex: "1 1 320px" }} required /><button className="btn small" type="submit">Add note</button></form></section>}

          {rtab === "extras" && <ExtrasAdmin key={q.id} quoteId={q.id} token={s.token} canWrite={w} onDone={setMsg} />}

          {rtab === "trip" && <ItineraryEditor key={q.id} quoteId={q.id} legs={q.legs} token={s.token} canWrite={can("itinerary.write")} onDone={setMsg} />}

          {rtab === "passengers" && can("passengers.read") && <section className="pn-card"><h2>Passengers</h2>
            {pax[q.id] ? (pax[q.id].length === 0 ? <p className="muted">The client has not added passenger details yet. They can after accepting an offer.</p> :
              <div className="tblwrap"><table className="tbl"><thead><tr><th>Name as on passport</th><th>Nationality</th><th>Date of birth</th><th>Passport</th><th>Expires</th></tr></thead><tbody>{pax[q.id].map(p => <tr key={p.id}><td>{p.full_name}</td><td>{p.nationality}</td><td>{p.dob}</td><td>{p.passport_no}</td><td>{p.passport_expiry}</td></tr>)}</tbody></table></div>) :
              <><p className="muted">Passport details are sensitive. Opening them is recorded in the activity log.</p><button className="btn small alt" onClick={async () => { const r = await call<{ passengers: Pax[] }>(`/api/admin/quotes/${q.id}/passengers`); if (r.ok) setPax({ ...pax, [q.id]: r.data.passengers }); }}>Show passenger details{pn ? ` (${pn})` : ""}</button></>}
            {pax[q.id] && <p className="muted" style={{ marginBottom: 0 }}>Use these only to arrange this trip.</p>}</section>}
        </div>);
      }

      const needle = fq.trim().toLowerCase();
      const shown = qs.quotes.filter(q => (!fs || q.status === fs) && (!fa || (fa === "none" ? !q.assigned_to : q.assigned_to === fa)) && (!due || isDue(q)) &&
        (!needle || [q.id, q.name, q.email, q.phone ?? "", route(q.legs), q.notes ?? ""].join(" ").toLowerCase().includes(needle)))
        .sort((a, b) => sort === "old" ? a.created_at.localeCompare(b.created_at) : sort === "follow" ? (a.follow_up || "9999").localeCompare(b.follow_up || "9999") : b.created_at.localeCompare(a.created_at));
      const filtered = !!(fq || fs || fa || due);
      return (<div className="pn-section">
        <div className="pn-filters" role="search">
          <input aria-label="Search requests" placeholder="Search name, email, phone, request ID or airport" value={fq} onChange={e => setFq(e.target.value)} />
          <select aria-label="Filter by status" value={fs} onChange={e => setFs(e.target.value)}><option value="">All statuses</option>{STATUSES.map(x => <option key={x} value={x}>{label(x)}</option>)}</select>
          <select aria-label="Filter by owner" value={fa} onChange={e => setFa(e.target.value)}><option value="">Anyone</option><option value="none">Unassigned</option>{sum.team.map(t => <option key={t} value={t}>{t}</option>)}</select>
          <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="follow">By follow-up date</option></select>
          <label className="pn-check"><input type="checkbox" checked={due} onChange={e => setDue(e.target.checked)} /> Follow-up due</label>
          {filtered && <button className="btn small alt" onClick={clearReq}>Clear filters</button>}
        </div>
        <p className="muted" style={{ margin: 0 }}>Showing {shown.length} of {qs.quotes.length} requests{filtered ? " (filtered)" : ""}.</p>
        {shown.length === 0 ? <div className="pn-empty"><h3>{qs.quotes.length ? "No requests match these filters" : "No requests yet"}</h3><p>{qs.quotes.length ? "Try clearing a filter." : "New requests from the website appear here and are emailed to the team."}</p></div> :
        <div className="tblwrap"><table className="tbl"><thead><tr><th>Request</th><th>Client</th><th>Trip</th><th>Status</th><th>Handled by</th><th>Follow up</th></tr></thead><tbody>
          {shown.map(q => { const ms = qs.messageStats.find(m => m.quote_id === q.id), no = qs.offers.filter(o => o.quote_id === q.id).length; return (
            <tr key={q.id} className="pn-row" onClick={() => nav.go("requests", q.id)}>
              <td style={{ whiteSpace: "nowrap" }}><a className="link" href={"#requests/" + encodeURIComponent(q.id)} onClick={e => e.stopPropagation()}>{q.id}</a><br /><span className="muted">{day(q.created_at)}</span></td>
              <td>{q.name}{q.member_id ? <> <span className="pill ok">member</span></> : null}<br /><span className="muted">{q.email || q.phone || "no contact"}</span></td>
              <td>{route(q.legs)}<br /><span className="muted">{q.legs[0]?.date ? day(q.legs[0].date) : ""}{q.pax ? ` · ${q.pax} pax` : ""}</span></td>
              <td><span className={pillClass(q.status)}>{label(q.status)}</span>{ms?.last_side === "client" && <><br /><span className="pill warn" style={{ marginTop: 4 }}>awaiting reply</span></>}{no > 0 && q.status === "new" ? null : null}</td>
              <td>{q.assigned_to ? <span title={q.assigned_to}>{q.assigned_to.split("@")[0]}</span> : <span className="muted">Unassigned</span>}</td>
              <td>{q.follow_up ? <>{day(q.follow_up)}{isDue(q) && <> <span className="pill warn">due</span></>}</> : <span className="muted">—</span>}</td></tr>); })}
        </tbody></table></div>}
      </div>);
    })()}

    {tab === "members" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Member</th><th>Company</th><th>Requests</th><th>Joined</th><th>Relationship manager</th><th>Status</th></tr></thead><tbody>
      {mem.length === 0 && <tr><td colSpan={6} className="muted">No members yet.</td></tr>}
      {mem.map(m => <tr key={m.id}><td>{m.name || "—"}<br /><span className="muted">{m.email}{m.phone ? ` · ${m.phone}` : ""}</span></td><td>{m.company || "—"}</td><td>{m.requests}</td><td>{day(m.created_at)}</td>
        <td><form className="pn-ctl" style={{ flexDirection: "column", alignItems: "stretch", minWidth: 200 }} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); act(`/api/admin/members/${m.id}`, "PATCH", { manager: { name: f.get("name"), email: f.get("email"), phone: f.get("phone") } }, "Relationship manager saved."); }}>
          <input name="name" aria-label="Manager name" placeholder="Name" defaultValue={m.manager_name ?? ""} maxLength={100} /><input name="phone" aria-label="Manager phone" placeholder="Phone / WhatsApp" defaultValue={m.manager_phone ?? ""} maxLength={30} /><input name="email" aria-label="Manager email" placeholder="Email" defaultValue={m.manager_email ?? ""} maxLength={120} /><button className="btn small alt" type="submit">Save</button></form></td>
        <td><select aria-label="Member status" value={m.status} onChange={e => act(`/api/admin/members/${m.id}`, "PATCH", { status: e.target.value })}><option value="pending">pending review</option><option value="active">active</option><option value="suspended">suspended</option></select></td></tr>)}
    </tbody></table></div>}

    {tab === "payments" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Payment</th><th>Request</th><th>Type</th><th>Amount</th><th>Provider</th><th>Status</th><th>Created</th></tr></thead><tbody>
      {qs.payments.length === 0 && <tr><td colSpan={7} className="muted">No payment requests yet.</td></tr>}
      {qs.payments.map(p => <tr key={p.id}><td>{p.id}</td><td>{p.quote_id}</td><td>{p.kind}</td><td>{money(p.amount_minor, p.currency)}</td><td>{p.provider}</td><td><span className={pillClass(p.status)}>{p.status}</span>{(p.status === "paid" || p.status === "refunded") && <> <a className="link" href={`/doc/receipt/${p.id}`} target="_blank" rel="noreferrer">receipt</a></>}</td><td>{day(p.created_at)}</td></tr>)}
    </tbody></table></div>}

    {tab === "empty-legs" && <>
      <p className="muted">Add only legs that an operator has actually told you about. They appear on the public Empty legs page until the departure date.</p>
      {can("emptylegs.write") && <form className="fm" onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; if (await act("/api/admin/empty-legs", "POST", Object.fromEntries(new FormData(form)), "Empty leg added.")) form.reset(); }}>
        <div className="row"><label>From code<input name="from_code" required maxLength={4} placeholder="BOM" /></label><label>From city<input name="from_city" required maxLength={80} /></label></div>
        <div className="row"><label>To code<input name="to_code" required maxLength={4} placeholder="DXB" /></label><label>To city<input name="to_city" required maxLength={80} /></label></div>
        <div className="row"><label>Date<input name="depart_date" type="date" required /></label><label>Seats<input name="seats" type="number" min="1" max="30" /></label></div>
        <label>Aircraft<input name="aircraft" required maxLength={100} /></label><label>Note<input name="note" maxLength={300} /></label><button className="btn" type="submit">Add empty leg</button></form>}
      <div className="tblwrap" style={{ marginTop: 20 }}><table className="tbl"><thead><tr><th>Route</th><th>Date</th><th>Aircraft</th><th>Status</th><th /></tr></thead><tbody>
        {legs.length === 0 && <tr><td colSpan={5} className="muted">None added yet.</td></tr>}
        {legs.map(l => <tr key={l.id}><td>{l.from_city} ({l.from_code}) → {l.to_city} ({l.to_code})</td><td>{l.depart_date}</td><td>{l.aircraft}</td><td><span className={pillClass(l.status === "active" ? "active" : "cancelled")}>{l.status}</span></td><td>{l.status === "active" && can("emptylegs.write") && <button className="btn small alt" onClick={() => act(`/api/admin/empty-legs?id=${l.id}`, "DELETE", undefined, "Removed.")}>Remove</button>}</td></tr>)}
      </tbody></table></div></>}

    {tab === "operators" && (() => {
      const soon = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), t0 = today();
      const dateCell = (d: string | null) => d ? <span className={d <= t0 ? "pill bad" : d <= soon ? "pill warn" : "pill ok"}>{d}{d <= t0 ? " expired" : d <= soon ? " soon" : ""}</span> : <span className="muted">—</span>;
      const cur = editOp && editOp !== "new" ? editOp : null;
      return (<>
        <p className="muted">The operators we fly with. Enter only what you have seen in their documents. An operator can be marked verified only when the AOC number and the AOC and insurance expiry dates are filled in.</p>
        {can("operators.write") && <p><button className="btn small" onClick={() => setEditOp(editOp ? null : "new")}>{editOp ? "Close the form" : "Add an operator"}</button></p>}
        {editOp && <form key={cur?.id ?? "new"} className="fm" onSubmit={async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); if (await act(cur ? `/api/admin/operators/${cur.id}` : "/api/admin/operators", cur ? "PATCH" : "POST", f, cur ? "Operator updated." : "Operator added.")) setEditOp(null); }}>
          <div className="row"><label>Operator name<input name="name" required maxLength={120} defaultValue={cur?.name ?? ""} /></label><label>Country<input name="country" maxLength={60} defaultValue={cur?.country ?? ""} /></label></div>
          <div className="row"><label>Base airport (code)<input name="base_airport" maxLength={8} defaultValue={cur?.base_airport ?? ""} /></label><label>Status<select name="status" defaultValue={cur?.status ?? "prospect"}><option value="prospect">prospect (not yet checked)</option><option value="verified">verified (documents seen)</option><option value="suspended">suspended</option><option value="inactive">inactive</option></select></label></div>
          <div className="row"><label>Contact name<input name="contact_name" maxLength={100} defaultValue={cur?.contact_name ?? ""} /></label><label>Contact email<input name="contact_email" type="email" maxLength={120} defaultValue={cur?.contact_email ?? ""} /></label></div>
          <div className="row"><label>Contact phone<input name="contact_phone" maxLength={30} defaultValue={cur?.contact_phone ?? ""} /></label><label>AOC (air operator certificate) number<input name="aoc_number" maxLength={60} defaultValue={cur?.aoc_number ?? ""} /></label></div>
          <div className="row"><label>AOC expiry<input name="aoc_expiry" type="date" defaultValue={cur?.aoc_expiry ?? ""} /></label><label>Insurance expiry<input name="insurance_expiry" type="date" defaultValue={cur?.insurance_expiry ?? ""} /></label></div>
          <div className="row"><label>Independent safety rating (as reviewed)<input name="safety_rating" maxLength={120} defaultValue={cur?.safety_rating ?? ""} placeholder="for example the rating body and level" /></label><label>Safety rating checked on<input name="safety_checked_on" type="date" defaultValue={cur?.safety_checked_on ?? ""} /></label></div>
          <label>Fleet<input name="fleet" maxLength={500} defaultValue={cur?.fleet ?? ""} /></label><label>Notes<input name="notes" maxLength={1000} defaultValue={cur?.notes ?? ""} /></label>
          <button className="btn" type="submit">{cur ? "Save changes" : "Add operator"}</button></form>}
        <div className="tblwrap" style={{ marginTop: 16 }}><table className="tbl"><thead><tr><th>Operator</th><th>Status</th><th>AOC</th><th>Insurance</th><th>Safety review</th><th>Contact</th><th /></tr></thead><tbody>
          {ops.length === 0 && <tr><td colSpan={7} className="muted">No operators added yet.</td></tr>}
          {ops.map(o => <tr key={o.id}><td>{o.name}<br /><span className="muted">{[o.country, o.base_airport].filter(Boolean).join(" · ")}</span></td><td><span className={pillClass(o.status === "verified" ? "active" : o.status === "suspended" ? "suspended" : "new")}>{o.status}</span></td>
            <td>{o.aoc_number || "—"}<br />{dateCell(o.aoc_expiry)}</td><td>{dateCell(o.insurance_expiry)}</td><td>{o.safety_rating || "—"}{o.safety_checked_on && <><br /><span className="muted">checked {day(o.safety_checked_on)}</span></>}</td>
            <td>{o.contact_name || "—"}<br /><span className="muted">{[o.contact_email, o.contact_phone].filter(Boolean).join(" · ")}</span></td><td>{can("operators.write") && <button className="btn small alt" onClick={() => setEditOp(o)}>Edit</button>}</td></tr>)}
        </tbody></table></div></>); })()}

    {tab === "enquiries" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Company</th><th>Contact</th><th>Country</th><th>Fleet</th><th>Received</th></tr></thead><tbody>
      {sum.operatorLeads.length === 0 && <tr><td colSpan={5} className="muted">No operator enquiries yet.</td></tr>}
      {sum.operatorLeads.map(o => <tr key={o.id}><td>{o.company}</td><td>{o.contact}<br /><span className="muted">{o.email}</span></td><td>{o.country || "—"}</td><td>{o.fleet || "—"}</td><td>{day(o.created_at)}</td></tr>)}
    </tbody></table></div>}

    {tab === "activity" && <>
      <form onSubmit={e => { e.preventDefault(); setApplied(aq); }} style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 12px" }}>
        <input aria-label="Who" placeholder="Who (email)" value={aq.actor} onChange={e => setAq({ ...aq, actor: e.target.value })} />
        <input aria-label="Action" placeholder="Action, e.g. offer" value={aq.action} onChange={e => setAq({ ...aq, action: e.target.value })} />
        <input aria-label="Reference" placeholder="Request or payment ID" value={aq.ref} onChange={e => setAq({ ...aq, ref: e.target.value })} />
        <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>From <input type="date" aria-label="From date" value={aq.from} onChange={e => setAq({ ...aq, from: e.target.value })} /></label>
        <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>To <input type="date" aria-label="To date" value={aq.to} onChange={e => setAq({ ...aq, to: e.target.value })} /></label>
        <button className="btn small" type="submit">Apply</button>
        <button className="btn small alt" type="button" onClick={() => { setAq(blankQ); setApplied(blankQ); }}>Clear</button>
        <button className="btn small alt" type="button" onClick={async () => {
          const p = new URLSearchParams(Object.entries(applied).filter(([, v]) => v)); p.set("format", "csv");
          const r = await fetch("/api/admin/audit?" + p, { headers: { authorization: "Bearer " + s.token } });
          if (!r.ok) { setMsg("Could not export."); return; }
          const url = URL.createObjectURL(await r.blob()); const el = document.createElement("a"); el.href = url; el.download = "jets-activity.csv"; el.click(); URL.revokeObjectURL(url); setMsg("Activity log downloaded.");
        }}>Download CSV</button></form>
      <p className="muted" style={{ margin: "0 0 8px" }}>Showing {audit.length} entries (newest first). Passport details and message text are never written to this log.</p>
      <div className="tblwrap"><table className="tbl"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Detail</th></tr></thead><tbody>
        {audit.length === 0 && <tr><td colSpan={4} className="muted">Nothing matches.</td></tr>}
        {audit.map(e => <tr key={e.id}><td>{new Date(e.ts).toLocaleString("en-GB")}</td><td>{e.actor}</td><td>{e.action}</td><td>{[e.entity_id, e.detail].filter(Boolean).join(" · ")}</td></tr>)}
      </tbody></table></div></>}

    {tab === "team" && <>
      <p className="muted">Owners can do everything. Everyone else gets one role. <b>Sales</b>: requests, offers, messages, notes, members, passengers and empty legs. <b>Finance</b>: payments, payment requests and receipts, and can read requests. <b>Operations</b>: operators, passengers and empty legs, and can read requests. Staff must sign in with a verified Baalvion email. Switching someone off works on their next click.</p>
      <p className="muted">Owners (set on the server): {team?.owners.length ? team.owners.join(", ") : "—"}</p>
      <form className="fm" onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; if (await act("/api/admin/team", "POST", Object.fromEntries(new FormData(form)), "Team member saved.")) form.reset(); }}>
        <div className="row"><label>Email<input name="email" type="email" required maxLength={120} /></label><label>Role<select name="role" defaultValue="sales"><option value="sales">sales</option><option value="finance">finance</option><option value="operations">operations</option></select></label></div>
        <button className="btn" type="submit">Add or update</button></form>
      <div className="tblwrap" style={{ marginTop: 16 }}><table className="tbl"><thead><tr><th>Person</th><th>Role</th><th>Status</th><th>Added</th><th /></tr></thead><tbody>
        {(!team || team.staff.length === 0) && <tr><td colSpan={5} className="muted">No team members yet.</td></tr>}
        {team?.staff.map(m => <tr key={m.email}><td>{m.email}<br /><span className="muted">added by {m.added_by}</span></td>
          <td><select aria-label={"Role for " + m.email} value={m.role} onChange={e => act("/api/admin/team/" + encodeURIComponent(m.email), "PATCH", { role: e.target.value }, "Role changed.")}><option value="sales">sales</option><option value="finance">finance</option><option value="operations">operations</option></select></td>
          <td><span className={m.active ? "pill ok" : "pill bad"}>{m.active ? "on" : "off"}</span></td><td>{day(m.created_at)}</td>
          <td><button className="btn small alt" onClick={() => act("/api/admin/team/" + encodeURIComponent(m.email), "PATCH", { active: !m.active }, m.active ? "Switched off." : "Switched on.")}>{m.active ? "Switch off" : "Switch on"}</button></td></tr>)}
      </tbody></table></div></>}
  </PanelShell>);
}
