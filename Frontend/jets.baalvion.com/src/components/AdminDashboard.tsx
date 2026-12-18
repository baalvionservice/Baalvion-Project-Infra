"use client";
import { useCallback, useEffect, useState } from "react";
import { useSession, api, signOut } from "@/lib/session";
import SignInGate from "./SignInGate";
import { money, day, pillClass, label, route, type Leg } from "./Fmt";

type N = { status: string; n: number };
type Sum = { members: N[]; membersNew7: number; quotes: N[]; quotesNew7: number; series: { day: string; n: number }[]; offers: N[]; payments: { status: string; currency: string; n: number; minor: number }[]; emptyLegs: number; operatorLeads: { id: string; created_at: string; company: string; contact: string; email: string; country: string | null; fleet: string | null }[]; events: { id: number; ts: string; actor: string; action: string; entity: string | null; entity_id: string | null; detail: string | null }[]; config: { paymentsLive: boolean; smtp: boolean; gateway: boolean }; you: string };
type Q = { id: string; created_at: string; name: string; email: string; phone: string | null; status: string; legs: Leg[]; pax: number | null; category: string | null; notes: string | null; assigned_to: string | null; member_id: string | null };
type O = { id: string; quote_id: string; operator: string; aircraft: string; price_minor: number; currency: string; status: string; deposit_pct: number };
type P = { id: string; offer_id: string; quote_id: string; kind: string; amount_minor: number; currency: string; provider: string; status: string; created_at: string };
type Mem = { id: string; email: string; name: string | null; phone: string | null; company: string | null; status: string; created_at: string; last_seen: string | null; requests: number };
type EL = { id: string; from_code: string; from_city: string; to_code: string; to_city: string; depart_date: string; aircraft: string; seats: number | null; status: string };
const STATUSES = ["new", "in_progress", "offered", "accepted", "paid", "completed", "cancelled", "lost"];
const count = (a: N[], s?: string) => a.filter(x => !s || x.status === s).reduce((t, x) => t + x.n, 0);

export default function AdminDashboard() {
  const s = useSession();
  const [tab, setTab] = useState("requests"); const [sum, setSum] = useState<Sum | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [qs, setQs] = useState<{ quotes: Q[]; offers: O[]; payments: P[] } | null>(null); const [mem, setMem] = useState<Mem[]>([]); const [legs, setLegs] = useState<EL[]>([]);
  const [open, setOpen] = useState("");
  const call = useCallback(async <T,>(p: string, init?: RequestInit) => api<T>(s.token, p, init), [s.token]);
  const load = useCallback(async () => {
    if (s.state !== "in") return;
    const a = await call<Sum>("/api/admin/summary");
    if (!a.ok) { setErr(a.status === 403 ? "This account is not a Baalvion Jets administrator." : a.data.error || "Could not load."); return; }
    setSum(a.data);
    const [b, c, d] = await Promise.all([call<{ quotes: Q[]; offers: O[]; payments: P[] }>("/api/admin/quotes"), call<{ members: Mem[] }>("/api/admin/members"), call<{ legs: EL[] }>("/api/admin/empty-legs")]);
    if (b.ok) setQs(b.data); if (c.ok) setMem(c.data.members); if (d.ok) setLegs(d.data.legs);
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
      <div><b>{conv}%</b><span>requests that became bookings</span></div>
      <div><b>{paid.length ? paid.map(p => money(p.minor, p.currency)).join(" + ") : "0"}</b><span>collected through the site</span></div>
    </div>
    <p className="muted" style={{ marginBottom: 0 }}>Requests per day, last 14 days</p>
    <div className="bars" role="img" aria-label="Requests per day">{sum.series.length ? sum.series.map(x => <i key={x.day} title={`${x.day}: ${x.n}`} style={{ height: `${(x.n / max) * 100}%` }} />) : <span className="muted">No requests yet.</span>}</div>

    <div className="tabs2" role="tablist">{["requests", "members", "payments", "empty legs", "operators", "activity"].map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>

    {tab === "requests" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Request</th><th>Client</th><th>Trip</th><th>Status</th><th>Handled by</th><th /></tr></thead><tbody>
      {qs.quotes.length === 0 && <tr><td colSpan={6} className="muted">No requests yet.</td></tr>}
      {qs.quotes.map(q => { const offers = qs.offers.filter(o => o.quote_id === q.id); return (<tr key={q.id}>
        <td>{q.id}<br /><span className="muted">{day(q.created_at)}</span></td>
        <td>{q.name}<br /><span className="muted">{q.email || "no email"} · {q.phone}</span>{q.member_id && <><br /><span className="pill ok">member</span></>}</td>
        <td>{route(q.legs)}<br /><span className="muted">{q.legs[0]?.date}{q.pax ? ` · ${q.pax} pax` : ""}{q.category ? ` · ${q.category}` : ""}</span>{q.notes && <><br /><span className="muted">“{q.notes}”</span></>}</td>
        <td><select aria-label="Status" value={q.status} onChange={e => act(`/api/admin/quotes/${q.id}`, "PATCH", { status: e.target.value })}>{STATUSES.map(x => <option key={x} value={x}>{label(x)}</option>)}</select></td>
        <td><input aria-label="Handled by" defaultValue={q.assigned_to ?? ""} placeholder="name" onBlur={e => e.target.value !== (q.assigned_to ?? "") && act(`/api/admin/quotes/${q.id}`, "PATCH", { assigned_to: e.target.value })} style={{ width: 110 }} /></td>
        <td style={{ minWidth: 260 }}>
          {offers.map(o => (<div key={o.id} style={{ marginBottom: 8 }}>{o.aircraft} · {money(o.price_minor, o.currency)} <span className={pillClass(o.status)}>{o.status}</span>
            {o.status === "accepted" && <form onSubmit={e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); act(`/api/admin/offers/${o.id}/payment`, "POST", f, "Payment request created and the client emailed."); }} style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              <select name="kind" aria-label="Payment type">{o.deposit_pct < 100 ? <><option value="deposit">deposit</option><option value="balance">balance</option></> : null}<option value="full">full</option></select>
              <select name="provider" aria-label="Provider"><option>razorpay</option><option>cashfree</option><option>payu</option><option>stripe</option><option>paypal</option></select>
              <button className="btn small" type="submit">Request payment</button></form>}</div>))}
          <button className="btn small alt" onClick={() => setOpen(open === q.id ? "" : q.id)}>{open === q.id ? "Close" : "Make an offer"}</button>
          {open === q.id && <form className="fm" style={{ marginTop: 10 }} onSubmit={e => makeOffer(e, q.id)}>
            <label>Operator<input name="operator" required maxLength={120} /></label><label>Aircraft<input name="aircraft" required maxLength={120} placeholder="e.g. Challenger 350" /></label>
            <div className="row"><label>All-in price<input name="price" type="number" min="1" step="0.01" required /></label><label>Currency<input name="currency" defaultValue="INR" maxLength={3} required /></label></div>
            <div className="row"><label>Deposit % to confirm<input name="deposit_pct" type="number" min="1" max="100" defaultValue="100" /></label><label>Balance due (days before departure)<input name="balance_due_days" type="number" min="0" max="90" defaultValue="0" /></label></div>
            <label>Offer valid until<input name="valid_until" type="date" /></label>
            <label>Included<textarea name="inclusions" rows={2} maxLength={1500} /></label><label>Not included<textarea name="exclusions" rows={2} maxLength={1500} /></label>
            <label>Cancellation terms (from the operator contract)<textarea name="cancellation_terms" rows={3} required maxLength={2000} /></label>
            <button className="btn" type="submit">Send offer</button></form>}
        </td></tr>); })}
    </tbody></table></div>}

    {tab === "members" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Member</th><th>Company</th><th>Requests</th><th>Joined</th><th>Status</th></tr></thead><tbody>
      {mem.length === 0 && <tr><td colSpan={5} className="muted">No members yet.</td></tr>}
      {mem.map(m => <tr key={m.id}><td>{m.name || "—"}<br /><span className="muted">{m.email}{m.phone ? ` · ${m.phone}` : ""}</span></td><td>{m.company || "—"}</td><td>{m.requests}</td><td>{day(m.created_at)}</td>
        <td><select aria-label="Member status" value={m.status} onChange={e => act(`/api/admin/members/${m.id}`, "PATCH", { status: e.target.value })}><option value="pending">pending review</option><option value="active">active</option><option value="suspended">suspended</option></select></td></tr>)}
    </tbody></table></div>}

    {tab === "payments" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Payment</th><th>Request</th><th>Type</th><th>Amount</th><th>Provider</th><th>Status</th><th>Created</th></tr></thead><tbody>
      {qs.payments.length === 0 && <tr><td colSpan={7} className="muted">No payment requests yet.</td></tr>}
      {qs.payments.map(p => <tr key={p.id}><td>{p.id}</td><td>{p.quote_id}</td><td>{p.kind}</td><td>{money(p.amount_minor, p.currency)}</td><td>{p.provider}</td><td><span className={pillClass(p.status)}>{p.status}</span></td><td>{day(p.created_at)}</td></tr>)}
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

    {tab === "operators" && <div className="tblwrap"><table className="tbl"><thead><tr><th>Company</th><th>Contact</th><th>Country</th><th>Fleet</th><th>Received</th></tr></thead><tbody>
      {sum.operatorLeads.length === 0 && <tr><td colSpan={5} className="muted">No operator enquiries yet.</td></tr>}
      {sum.operatorLeads.map(o => <tr key={o.id}><td>{o.company}</td><td>{o.contact}<br /><span className="muted">{o.email}</span></td><td>{o.country || "—"}</td><td>{o.fleet || "—"}</td><td>{day(o.created_at)}</td></tr>)}
    </tbody></table></div>}

    {tab === "activity" && <div className="tblwrap"><table className="tbl"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Detail</th></tr></thead><tbody>
      {sum.events.map(e => <tr key={e.id}><td>{new Date(e.ts).toLocaleString("en-GB")}</td><td>{e.actor}</td><td>{e.action}</td><td>{[e.entity_id, e.detail].filter(Boolean).join(" · ")}</td></tr>)}
    </tbody></table></div>}
  </>);
}
