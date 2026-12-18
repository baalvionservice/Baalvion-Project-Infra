"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/session";
import { LEG_STATUSES, type ItLeg, type Itinerary } from "@/lib/itinerary";
import { label, type Leg } from "./Fmt";

const blank = (l?: Leg): ItLeg => ({ from: l?.from ?? "", to: l?.to ?? "", departs: l?.date ? l.date + "T09:00" : "", arrives: "", aircraft: "", tail: "", crew: "", ground: "", notes: "", status: "scheduled" });

// Staff write the trip itinerary here. Nothing reaches the client until it is published.
export default function ItineraryEditor({ quoteId, legs: reqLegs, token, canWrite, onDone }: { quoteId: string; legs: Leg[]; token: string; canWrite: boolean; onDone: (m: string) => void }) {
  const [legs, setLegs] = useState<ItLeg[] | null>(null); const [published, setPublished] = useState(false); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { api<{ itinerary: Itinerary | null }>(token, `/api/admin/quotes/${quoteId}/itinerary`).then(r => { if (!r.ok) return setErr(r.data.error || "Could not load."); setLegs(r.data.itinerary?.legs ?? reqLegs.map(blank)); setPublished(!!r.data.itinerary?.published); }); }, [token, quoteId, reqLegs]);
  if (!legs) return <p className="muted">{err || "Loading…"}</p>;
  const set = (i: number, k: keyof ItLeg, v: string) => setLegs(legs.map((l, j) => j === i ? { ...l, [k]: v } : l));
  async function save(publish: boolean) {
    setBusy(true); setErr("");
    const r = await api<{ emailed?: boolean }>(token, `/api/admin/quotes/${quoteId}/itinerary`, { method: "PUT", body: JSON.stringify({ legs, published: publish }) });
    setBusy(false);
    if (!r.ok) return setErr(r.data.error || "Could not save.");
    setPublished(publish); onDone(publish ? (r.data.emailed ? "Itinerary published and the client emailed." : "Itinerary published.") : "Itinerary saved as a draft. The client cannot see it yet.");
  }
  return (<section className="pn-card"><h2>Trip itinerary {published ? <span className="pill ok">published</span> : <span className="pill warn">draft</span>}</h2>
    <p className="muted">Times are the local time at each airport. The client sees this only once you publish, and can add it to their calendar. Update the status as the trip happens (delayed, departed, landed).</p>
    {legs.map((l, i) => (<fieldset key={i} className="pn-leg" disabled={!canWrite}><legend>Flight {i + 1}</legend>
      <div className="row"><label>From<input value={l.from} onChange={e => set(i, "from", e.target.value)} maxLength={60} /></label><label>To<input value={l.to} onChange={e => set(i, "to", e.target.value)} maxLength={60} /></label></div>
      <div className="row"><label>Departs (local)<input type="datetime-local" value={l.departs} onChange={e => set(i, "departs", e.target.value)} /></label><label>Arrives (local)<input type="datetime-local" value={l.arrives} onChange={e => set(i, "arrives", e.target.value)} /></label></div>
      <div className="row"><label>Aircraft<input value={l.aircraft} onChange={e => set(i, "aircraft", e.target.value)} maxLength={80} /></label><label>Registration<input value={l.tail} onChange={e => set(i, "tail", e.target.value)} maxLength={20} /></label></div>
      <label>Crew<input value={l.crew} onChange={e => set(i, "crew", e.target.value)} maxLength={200} placeholder="Captain, first officer, cabin crew" /></label>
      <label>Ground contact at departure<input value={l.ground} onChange={e => set(i, "ground", e.target.value)} maxLength={300} placeholder="Name, phone and where to meet" /></label>
      <label>Notes for the client<input value={l.notes} onChange={e => set(i, "notes", e.target.value)} maxLength={500} /></label>
      <label>Status<select value={l.status} onChange={e => set(i, "status", e.target.value)}>{LEG_STATUSES.map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label>
      {legs.length > 1 && <button type="button" className="btn small alt" onClick={() => setLegs(legs.filter((_, j) => j !== i))}>Remove this flight</button>}
    </fieldset>))}
    {err && <p className="err" role="alert">{err}</p>}
    {canWrite && <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {legs.length < 8 && <button type="button" className="btn small alt" onClick={() => setLegs([...legs, blank()])}>Add a flight</button>}
      <button type="button" className="btn small alt" disabled={busy} onClick={() => save(false)}>Save draft</button>
      <button type="button" className="btn small" disabled={busy} onClick={() => save(true)}>{published ? "Save and update client" : "Publish to client"}</button></p>}
  </section>);
}
