"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import { useSession, api, signOut } from "@/lib/session";
import SignInGate from "./SignInGate";
import { money, day, pillClass, label, route, type Leg } from "./Fmt";

type N = { status: string; n: number };
type Sum = { members: N[]; membersNew7: number; quotes: N[]; quotesNew7: number; series: { day: string; n: number }[]; offers: N[]; payments: { status: string; currency: string; n: number; minor: number }[]; emptyLegs: number; operatorLeads: { id: string; created_at: string; company: string; contact: string; email: string; country: string | null; fleet: string | null }[]; events: { id: number; ts: string; actor: string; action: string; entity: string | null; entity_id: string | null; detail: string | null }[]; config: { paymentsLive: boolean; smtp: boolean; gateway: boolean }; followUpsDue: number; awaitingReply: number; operatorExpiries: number; oldestNewAt: string | null; team: string[]; you: string };
type Q = { id: string; created_at: string; name: string; email: string; phone: string | null; status: string; legs: Leg[]; pax: number | null; category: string | null; notes: string | null; assigned_to: string | null; member_id: string | null; follow_up: string | null };
type Note = { id: string; quote_id: string; created_at: string; author: string; body: string };
type Msg = { id: string; created_at: string; side: string; author: string; body: string };
type Op = { id: string; name: string; country: string | null; base_airport: string | null; contact_name: string | null; contact_email: string | null; contact_phone: string | null; aoc_number: string | null; aoc_expiry: string | null; insurance_expiry: string | null; safety_rating: string | null; safety_checked_on: string | null; fleet: string | null; notes: string | null; status: string };
type Pax = { id: string; full_name: string; nationality: string; dob: string; passport_no: string; passport_expiry: string };
type O = { id: string; quote_id: string; operator: string; aircraft: string; price_minor: number; currency: string; status: string; deposit_pct: number };
type P = { id: string; offer_id: string; quote_id: string; kind: string; amount_minor: number; currency: string; provider: string; status: string; created_at: string };
type Mem = { id: string; email: string; name: string | null; phone: string | null; company: string | null; status: string; created_at: string; last_seen: string | null; requests: number };
type EL = { id: string; from_code: string; from_city: string; to_code: string; to_city: string; depart_date: string; aircraft: string; seats: number | null; status: string };
const STATUSES = ["new", "in_progress", "offered", "accepted", "paid", "completed", "cancelled", "lost"];
const ageText = (iso: string) => { const h = Math.floor((Date.now() - new Date(iso).getTime()) / 36e5); return h < 1 ? "<1 hour" : h < 48 ? `${h} hours` : `${Math.floor(h / 24)} days`; };
const today = () => new Date().toISOString().slice(0, 10);
const count = (a: N[], s?: string) => a.filter(x => !s || x.status === s).reduce((t, x) => t + x.n, 0);

export default function AdminDashboard() {
  const s = useSession();
  const [tab, setTab] = useState("requests"); const [sum, setSum] = useState<Sum | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [qs, setQs] = useState<{ quotes: Q[]; offers: O[]; payments: P[]; notes: Note[]; passengerCounts: { quote_id: string; n: number }[]; messageStats: { quote_id: string; n: number; last_side: string }[] } | null>(null); const [mem, setMem] = useState<Mem[]>([]); const [legs, setLegs] = useState<EL[]>([]);
  const [open, setOpen] = useState(""); const [detail, setDetail] = useState(""); const [pax, setPax] = useState<Record<string, Pax[]>>({});
  const [thread, setThread] = useState<Record<string, Msg[]>>({}); const [ops, setOps] = useState<Op[]>([]); const [editOp, setEditOp] = useState<Op | "new" | null>(null);
  const [fq, setFq] = useState(""); const [fs, setFs] = useState(""); const [fa, setFa] = useState(""); const [due, setDue] = useState(false); const [sort, setSort] = useState("new");
  const call = useCallback(async <T,>(p: string, init?: RequestInit) => api<T>(s.token, p, init), [s.token]);
  const load = useCallback(async () => {
    if (s.state !== "in") return;
    const a = await call<Sum>("/api/admin/summary");
    if (!a.ok) { setErr(a.status === 403 ? "This account is not a Baalvion Jets administrator." : a.data.error || "Could not load."); return; }
    setSum(a.data);
    const [b, c, d, e] = await Promise.all([call<{ quotes: Q[]; offers: O[]; payments: P[]; notes: Note[]; passengerCounts: { quote_id: string; n: number }[]; messageStats: { quote_id: string; n: number; last_side: string }[] }>("/api/admin/quotes"), call<{ members: Mem[] }>("/api/admin/members"), call<{ legs: EL[] }>("/api/admin/empty-legs"), call<{ operators: Op[] }>("/api/admin/operators")]);
    if (b.ok) setQs(b.data); if (c.ok) setMem(c.data.members); if (d.ok) setLegs(d.data.legs); if (e.ok) setOps(e.data.operators);
  }, [s.state, call]);
  useEffect(() => { load(); }, [load]);

  if (s.state !== "in") return <SignInGate s={s} path="/admin" what="the admin dashboard" />;
  if (err) return <p className="err">{err}</p>;
  if (!sum || !qs) return <p className="muted">Loading…</p>;
  const act = async (p: string, method: string, body?: unknown, ok = "Saved.") => { const r = await call(p, { method, body: body ? JSON.stringify(body) : undefined }); setMsg(r.ok ? ok : r.data.error || "Failed."); await load(); return r.ok; };
  const paid = sum.payments.filter(p => p.status === "paid");
  const max = Math.max(1, ...sum.series.map(x => x.n));
  const conv = count(sum.quotes) ? Math.round(((count(sum.quotes, "accepted") + count(sum.quotes, "paid") + count(sum.quotes, "completed")) / count(sum.quotes)) * 100) : 0;

  async function makeOffer(e: React.FormEvent<HTMLFormElement>, qid: string) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget));
    if (await act(`/api/admin/quotes/${qid}/offers`, "POST", f, "Offer created and the client emailed.")) setOpen("");
  }
  return (<>
    <p className="muted">Signed in as {sum.you} · <button className="link" onClick={() => signOut(s.token)}>Sign out</button></p>
    <div className="note" style={{ margin: "12px 0" }}>
      Payments: <b>{sum.config.paymentsLive ? "LIVE" : "OFF"}</b> {!sum.config.paymentsLive && "(payment links cannot be paid until live provider keys are confirmed)"} · Payment gateway: <b>{sum.config.gateway ? "connected" : "not configured"}</b> · Email: <b>{sum.config.smtp ? "on" : "not configured (alerts are only saved)"}</b>
    </div>
    {msg && <p className="note" role="status">{msg}</p>}
    <div className="kpi">
      <div><b>{count(sum.members)}</b><span>members ({count(sum.members, "pending")} waiting for approval, +{sum.membersNew7} this week)</span></div>
      <div><b>{count(sum.quotes)}</b><span>flight requests (+{sum.quotesNew7} this week)</span></div>
      <div><b>{count(sum.quotes, "new")}</b><span>new, not yet handled</span></div>
      <div><b>{count(sum.offers)}</b><span>offers sent ({count(sum.offers, "accepted")} accepted)</span></div>
      <div><b>{sum.awaitingReply}</b><span>client messages waiting for a reply</span></div>
      <div><b>{sum.operatorExpiries}</b><span>operator licences or insurance expiring within 60 days</span></div>
      <div><b>{sum.followUpsDue}</b><span>follow-ups due today or overdue</span></div>
      <div><b>{sum.oldestNewAt ? ageText(sum.oldestNewAt) : "—"}</b><span>oldest request not yet handled</span></div>
      <div><b>{conv}%</b><span>requests that became bookings</span></div>
      <div><b style={{ fontSize: "clamp(16px, 1.7vw, 22px)" }}>{paid.length ? paid.map(p => <span key={p.currency} style={{ display: "block", whiteSpace: "nowrap" }}>{money(p.minor, p.currency)}</span>) : "0"}</b><span>collected through the site</span></div>
    </div>
    <p className="muted" style={{ marginBottom: 0 }}>Requests per day, last 14 days</p>
    <div className="bars" role="img" aria-label="Requests per day">{sum.series.length ? sum.series.map(x => <i key={x.day} title={`${x.day}: ${x.n}`} style={{ height: `${(x.n / max) * 100}%` }} />) : <span className="muted">No requests yet.</span>}</div>

    <div className="tabs2" role="tablist">{["requests", "members", "payments", "empty legs", "operator register", "operator enquiries", "activity"].map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>

    {tab === "requests" && (() => {
      const needle = fq.trim().toLowerCase();
      const shown = qs.quotes.filter(q => (!fs || q.status === fs) && (!fa || (fa === "none" ? !q.assigned_to : q.assigned_to === fa)) && (!due || (q.follow_up && q.follow_up <= today() && ["new", "in_progress", "offered"].includes(q.status))) &&
        (!needle || [q.id, q.name, q.email, q.phone ?? "", route(q.legs), q.notes ?? ""].join(" ").toLowerCase().includes(needle)))
        .sort((a, b) => sort === "old" ? a.created_at.localeCompare(b.created_at) : sort === "follow" ? (a.follow_up || "9999").localeCompare(b.follow_up || "9999") : b.created_at.localeCompare(a.created_at));
      return (<>
      <div className="filters" role="search" style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "0 0 12px" }}>
        <input aria-label="Search requests" placeholder="Search name, email, phone, request ID or airport" value={fq} onChange={e => setFq(e.target.value)} style={{ flex: "1 1 260px" }} />
        <select aria-label="Filter by status" value={fs} onChange={e => setFs(e.target.value)}><option value="">All statuses</option>{STATUSES.map(x => <option key={x} value={x}>{label(x)}</option>)}</select>
        <select aria-label="Filter by owner" value={fa} onChange={e => setFa(e.target.value)}><option value="">Anyone</option><option value="none">Unassigned</option>{sum.team.map(t => <option key={t} value={t}>{t}</option>)}</select>
        <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="follow">Follow-up date</option></select>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" checked={due} onChange={e => setDue(e.target.checked)} /> Follow-up due</label>
      </div>
      <p className="muted" style={{ margin: "0 0 8px" }}>Showing {shown.length} of {qs.quotes.length} requests.</p>
      <div className="tblwrap"><table className="tbl"><thead><tr><th>Request</th><th>Client</th><th>Trip</th><th>Status</th><th>Owner and follow-up</th><th /></tr></thead><tbody>
      {shown.length === 0 && <tr><td colSpan={6} className="muted">{qs.quotes.length ? "No requests match these filters." : "No requests yet."}</td></tr>}
      {shown.map(q => { const offers = qs.offers.filter(o => o.quote_id === q.id); const notes = qs.notes.filter(n => n.quote_id === q.id); const pn = qs.passengerCounts.find(p => p.quote_id === q.id)?.n ?? 0; const ms = qs.messageStats.find(m => m.quote_id === q.id);
        const overdue = !!q.follow_up && q.follow_up <= today() && ["new", "in_progress", "offered"].includes(q.status);
        return (<Fragment key={q.id}><tr>
        <td>{q.id}<br /><span className="muted">{day(q.created_at)}</span>{ms?.last_side === "client" && <><br /><span className="pill warn">awaiting reply</span></>}</td>
        <td>{q.name}<br /><span className="muted">{q.email || "no email"} · {q.phone}</span>{q.member_id && <><br /><span className="pill ok">member</span></>}</td>
        <td>{route(q.legs)}<br /><span className="muted">{q.legs[0]?.date}{q.pax ? ` · ${q.pax} pax` : ""}{q.category ? ` · ${q.category}` : ""}</span>{q.notes && <><br /><span className="muted">“{q.notes}”</span></>}</td>
        <td><select aria-label="Status" value={q.status} onChange={e => act(`/api/admin/quotes/${q.id}`, "PATCH", { status: e.target.value })}>{STATUSES.map(x => <option key={x} value={x}>{label(x)}</option>)}</select></td>
        <td><select aria-label="Owner" value={q.assigned_to ?? ""} onChange={e => act(`/api/admin/quotes/${q.id}`, "PATCH", { assigned_to: e.target.value })}><option value="">Unassigned</option>{Array.from(new Set([...sum.team, ...(q.assigned_to ? [q.assigned_to] : [])])).map(t => <option key={t} value={t}>{t}</option>)}</select>
          <br /><label className="muted" style={{ fontSize: 12 }}>Follow up <input type="date" aria-label="Follow-up date" defaultValue={q.follow_up ?? ""} onBlur={e => e.target.value !== (q.follow_up ?? "") && act(`/api/admin/quotes/${q.id}`, "PATCH", { follow_up: e.target.value })} /></label>{overdue && <> <span className="pill warn">due</span></>}</td>
        <td style={{ minWidth: 260 }}>
          {offers.map(o => (<div key={o.id} style={{ marginBottom: 8 }}>{o.aircraft} · {money(o.price_minor, o.currency)} <span className={pillClass(o.status)}>{o.status}</span> <a className="link" href={`/doc/offer/${o.id}`} target="_blank" rel="noreferrer">quotation</a>
            {o.status === "accepted" && <form onSubmit={e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); act(`/api/admin/offers/${o.id}/payment`, "POST", f, "Payment request created and the client emailed."); }} style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              <select name="kind" aria-label="Payment type">{o.deposit_pct < 100 ? <><option value="deposit">deposit</option><option value="balance">balance</option></> : null}<option value="full">full</option></select>
              <select name="provider" aria-label="Provider"><option>razorpay</option><option>cashfree</option><option>payu</option><option>stripe</option><option>paypal</option></select>
              <button className="btn small" type="submit">Request payment</button></form>}</div>))}
          <button className="btn small alt" onClick={() => setOpen(open === q.id ? "" : q.id)}>{open === q.id ? "Close" : "Make an offer"}</button>{" "}
          <button className="btn small alt" onClick={async () => { const open2 = detail === q.id ? "" : q.id; setDetail(open2); if (open2) { const r = await call<{ messages: Msg[] }>(`/api/admin/quotes/${q.id}/messages`); if (r.ok) setThread(t => ({ ...t, [q.id]: r.data.messages })); } }}>{detail === q.id ? "Hide details" : `Messages (${ms?.n ?? 0}) · Notes (${notes.length}) · Passengers (${pn})`}</button>
          {open === q.id && <form className="fm" style={{ marginTop: 10 }} onSubmit={e => makeOffer(e, q.id)}>
            <label>Operator<input name="operator" required maxLength={120} /></label><label>Aircraft<input name="aircraft" required maxLength={120} placeholder="e.g. Challenger 350" /></label>
            <div className="row"><label>All-in price<input name="price" type="number" min="1" step="0.01" required /></label><label>Currency<input name="currency" defaultValue="INR" maxLength={3} required /></label></div>
            <div className="row"><label>Deposit % to confirm<input name="deposit_pct" type="number" min="1" max="100" defaultValue="100" /></label><label>Balance due (days before departure)<input name="balance_due_days" type="number" min="0" max="90" defaultValue="0" /></label></div>
            <label>Offer valid until<input name="valid_until" type="date" /></label>
            <label>Included<textarea name="inclusions" rows={2} maxLength={1500} /></label><label>Not included<textarea name="exclusions" rows={2} maxLength={1500} /></label>
            <label>Cancellation terms (from the operator contract)<textarea name="cancellation_terms" rows={3} required maxLength={2000} /></label>
            <button className="btn" type="submit">Send offer</button></form>}
        </td></tr>
        {detail === q.id && <tr><td colSpan={6}><div className="offer" style={{ background: "#10163a" }}>
          <h4>Messages with the client</h4>
          {(thread[q.id] ?? []).length === 0 && <p className="muted">No messages yet.</p>}
          {(thread[q.id] ?? []).map(m => <p key={m.id} style={{ margin: "6px 0", padding: "6px 10px", borderRadius: 10, background: m.side === "client" ? "#1b2250" : "#14301f", maxWidth: 640, marginLeft: m.side === "staff" ? "auto" : 0 }}><span className="muted">{m.side === "client" ? "Client" : m.author} · {new Date(m.created_at).toLocaleString("en-GB")}</span><br />{m.body}</p>)}
          <form onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; const body = String(new FormData(form).get("body") || ""); if (await act(`/api/admin/quotes/${q.id}/messages`, "POST", { body }, "Message sent. The client was emailed to read it in their member area.")) { form.reset(); const r = await call<{ messages: Msg[] }>(`/api/admin/quotes/${q.id}/messages`); if (r.ok) setThread(t => ({ ...t, [q.id]: r.data.messages })); } }} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <input name="body" aria-label="Reply to the client" placeholder="Write a reply to the client" maxLength={2000} style={{ flex: "1 1 320px" }} required /><button className="btn small" type="submit">Send reply</button></form>
          <h4 style={{ marginTop: 16 }}>Internal notes <span className="muted">(never shown to the client)</span></h4>
          {notes.length === 0 && <p className="muted">No notes yet.</p>}
          {notes.map(n => <p key={n.id} style={{ margin: "4px 0" }}><span className="muted">{new Date(n.created_at).toLocaleString("en-GB")} · {n.author}</span><br />{n.body}</p>)}
          <form onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; const body = String(new FormData(form).get("body") || ""); if (await act(`/api/admin/quotes/${q.id}/notes`, "POST", { body }, "Note added.")) form.reset(); }} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <input name="body" aria-label="New note" placeholder="Add a note, for example what the client asked for on the phone" maxLength={2000} style={{ flex: "1 1 320px" }} required /><button className="btn small" type="submit">Add note</button></form>
          <h4 style={{ marginTop: 16 }}>Passengers</h4>
          {pax[q.id] ? (pax[q.id].length === 0 ? <p className="muted">The client has not added passenger details yet. They can after accepting an offer.</p> :
            <div className="tblwrap"><table className="tbl"><thead><tr><th>Name as on passport</th><th>Nationality</th><th>Date of birth</th><th>Passport</th><th>Expires</th></tr></thead><tbody>{pax[q.id].map(p => <tr key={p.id}><td>{p.full_name}</td><td>{p.nationality}</td><td>{p.dob}</td><td>{p.passport_no}</td><td>{p.passport_expiry}</td></tr>)}</tbody></table></div>) :
            <button className="btn small alt" onClick={async () => { const r = await call<{ passengers: Pax[] }>(`/api/admin/quotes/${q.id}/passengers`); if (r.ok) setPax({ ...pax, [q.id]: r.data.passengers }); }}>Show passenger details{pn ? ` (${pn})` : ""}</button>}
          {pax[q.id] && <p className="muted" style={{ marginBottom: 0 }}>Passport details are sensitive. Viewing them is recorded in the activity log. Use them only to arrange this trip.</p>}
        </div></td></tr>}
        </Fragment>); })}
    </tbody></table></div></>); })()}

    {tab === "members" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Member</th><th>Company</th><th>Requests</th><th>Joined</th><th>Status</th></tr></thead><tbody>
      {mem.length === 0 && <tr><td colSpan={5} className="muted">No members yet.</td></tr>}
      {mem.map(m => <tr key={m.id}><td>{m.name || "—"}<br /><span className="muted">{m.email}{m.phone ? ` · ${m.phone}` : ""}</span></td><td>{m.company || "—"}</td><td>{m.requests}</td><td>{day(m.created_at)}</td>
        <td><select aria-label="Member status" value={m.status} onChange={e => act(`/api/admin/members/${m.id}`, "PATCH", { status: e.target.value })}><option value="pending">pending review</option><option value="active">active</option><option value="suspended">suspended</option></select></td></tr>)}
    </tbody></table></div>}

    {tab === "payments" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Payment</th><th>Request</th><th>Type</th><th>Amount</th><th>Provider</th><th>Status</th><th>Created</th></tr></thead><tbody>
      {qs.payments.length === 0 && <tr><td colSpan={7} className="muted">No payment requests yet.</td></tr>}
      {qs.payments.map(p => <tr key={p.id}><td>{p.id}</td><td>{p.quote_id}</td><td>{p.kind}</td><td>{money(p.amount_minor, p.currency)}</td><td>{p.provider}</td><td><span className={pillClass(p.status)}>{p.status}</span>{(p.status === "paid" || p.status === "refunded") && <> <a className="link" href={`/doc/receipt/${p.id}`} target="_blank" rel="noreferrer">receipt</a></>}</td><td>{day(p.created_at)}</td></tr>)}
    </tbody></table></div>}

    {tab === "empty legs" && <>
      <p className="muted">Add only legs that an operator has actually told you about. They appear on the public Empty legs page until the departure date.</p>
      <form className="fm" onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; if (await act("/api/admin/empty-legs", "POST", Object.fromEntries(new FormData(form)), "Empty leg added.")) form.reset(); }}>
        <div className="row"><label>From code<input name="from_code" required maxLength={4} placeholder="BOM" /></label><label>From city<input name="from_city" required maxLength={80} /></label></div>
        <div className="row"><label>To code<input name="to_code" required maxLength={4} placeholder="DXB" /></label><label>To city<input name="to_city" required maxLength={80} /></label></div>
        <div className="row"><label>Date<input name="depart_date" type="date" required /></label><label>Seats<input name="seats" type="number" min="1" max="30" /></label></div>
        <label>Aircraft<input name="aircraft" required maxLength={100} /></label><label>Note<input name="note" maxLength={300} /></label><button className="btn" type="submit">Add empty leg</button></form>
      <div className="tblwrap" style={{ marginTop: 20 }}><table className="tbl"><thead><tr><th>Route</th><th>Date</th><th>Aircraft</th><th>Status</th><th /></tr></thead><tbody>
        {legs.length === 0 && <tr><td colSpan={5} className="muted">None added yet.</td></tr>}
        {legs.map(l => <tr key={l.id}><td>{l.from_city} ({l.from_code}) → {l.to_city} ({l.to_code})</td><td>{l.depart_date}</td><td>{l.aircraft}</td><td><span className={pillClass(l.status === "active" ? "active" : "cancelled")}>{l.status}</span></td><td>{l.status === "active" && <button className="btn small alt" onClick={() => act(`/api/admin/empty-legs?id=${l.id}`, "DELETE", undefined, "Removed.")}>Remove</button>}</td></tr>)}
      </tbody></table></div></>}

    {tab === "operator register" && (() => {
      const soon = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), t0 = today();
      const dateCell = (d: string | null) => d ? <span className={d <= t0 ? "pill bad" : d <= soon ? "pill warn" : "pill ok"}>{d}{d <= t0 ? " expired" : d <= soon ? " soon" : ""}</span> : <span className="muted">—</span>;
      const cur = editOp && editOp !== "new" ? editOp : null;
      return (<>
        <p className="muted">The operators we fly with. Enter only what you have seen in their documents. An operator can be marked verified only when the AOC number and the AOC and insurance expiry dates are filled in.</p>
        <p><button className="btn small" onClick={() => setEditOp(editOp ? null : "new")}>{editOp ? "Close the form" : "Add an operator"}</button></p>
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
            <td>{o.contact_name || "—"}<br /><span className="muted">{[o.contact_email, o.contact_phone].filter(Boolean).join(" · ")}</span></td><td><button className="btn small alt" onClick={() => setEditOp(o)}>Edit</button></td></tr>)}
        </tbody></table></div></>); })()}

    {tab === "operator enquiries" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Company</th><th>Contact</th><th>Country</th><th>Fleet</th><th>Received</th></tr></thead><tbody>
      {sum.operatorLeads.length === 0 && <tr><td colSpan={5} className="muted">No operator enquiries yet.</td></tr>}
      {sum.operatorLeads.map(o => <tr key={o.id}><td>{o.company}</td><td>{o.contact}<br /><span className="muted">{o.email}</span></td><td>{o.country || "—"}</td><td>{o.fleet || "—"}</td><td>{day(o.created_at)}</td></tr>)}
    </tbody></table></div>}

    {tab === "activity" && <div className="tblwrap"><table className="tbl"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Detail</th></tr></thead><tbody>
      {sum.events.map(e => <tr key={e.id}><td>{new Date(e.ts).toLocaleString("en-GB")}</td><td>{e.actor}</td><td>{e.action}</td><td>{[e.entity_id, e.detail].filter(Boolean).join(" · ")}</td></tr>)}
    </tbody></table></div>}
  </>);
}
