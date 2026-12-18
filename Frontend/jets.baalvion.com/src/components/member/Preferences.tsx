"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/session";
import { categories } from "@/content";

type Travel = { home_airport: string; aircraft: string; catering: string; notes: string };
type Route = { id: string; from: string; to: string; pax: number };
type Prefs = { travel: Travel; routes: Route[] };
const today = () => new Date().toISOString().slice(0, 10);

// How the client likes to fly, plus the routes they fly again and again (one click to request them for a new date).
export default function Preferences({ token, name, email, phone, onDone, onRequested }: { token: string; name: string | null; email: string; phone: string | null; onDone: (m: string) => void; onRequested: () => void }) {
  const [p, setP] = useState<Prefs | null>(null); const [dates, setDates] = useState<Record<string, string>>({});
  const load = useCallback(async () => { const r = await api<{ prefs: Prefs }>(token, "/api/member/preferences"); if (r.ok) setP(r.data.prefs); }, [token]);
  useEffect(() => { load(); }, [load]);
  if (!p) return <p className="muted">Loading…</p>;
  const save = async (body: unknown, ok: string) => { const r = await api(token, "/api/member/preferences", { method: "PUT", body: JSON.stringify(body) }); onDone(r.ok ? ok : r.data.error || "Could not save."); if (r.ok) load(); return r.ok; };
  async function request(r: Route) {
    const date = dates[r.id];
    if (!date || date < today()) return onDone("Choose a date from today onwards.");
    if (!phone) return onDone("Add your phone number under My details first, so your broker can reach you.");
    const res = await api(token, "/api/quote", { method: "POST", body: JSON.stringify({ trip: "One way", legs: [{ from: r.from, to: r.to, date }], pax: String(r.pax), category: p!.travel.aircraft || "No preference", name: name || email, email, phone,
      notes: ["Requested from a saved route.", p!.travel.catering && `Catering: ${p!.travel.catering}.`, p!.travel.notes].filter(Boolean).join(" ") }) });
    if (res.ok) { onDone("Request sent. Your broker will reply with options."); onRequested(); } else onDone(res.data.error || "Could not send the request.");
  }
  return (<div className="pn-section">
    <section className="pn-card"><h2>How I like to fly</h2><p className="muted">Your broker sees this when preparing options, so you do not have to repeat yourself.</p>
      <form className="fm" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); save({ travel: Object.fromEntries(f) }, "Your preferences were saved."); }}>
        <div className="row"><label>Home airport (code)<input name="home_airport" defaultValue={p.travel.home_airport} maxLength={4} placeholder="BOM" /></label>
          <label>Preferred aircraft<select name="aircraft" defaultValue={p.travel.aircraft}><option value="">No preference</option>{categories.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}</select></label></div>
        <label>Catering<input name="catering" defaultValue={p.travel.catering} maxLength={300} placeholder="For example: vegetarian, no shellfish, sparkling water" /></label>
        <label>Anything else we should always know<input name="notes" defaultValue={p.travel.notes} maxLength={500} /></label>
        <button className="btn small" type="submit">Save preferences</button></form></section>
    <section className="pn-card"><h2>My routes</h2><p className="muted">The trips you fly often. Pick a date and send a request in one click.</p>
      {p.routes.length === 0 && <p className="muted">No saved routes yet.</p>}
      {p.routes.map(r => <p key={r.id} style={{ margin: "8px 0", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}><b>{r.from} → {r.to}</b><span className="muted">{r.pax} passengers</span>
        <input type="date" aria-label={`Date for ${r.from} to ${r.to}`} min={today()} value={dates[r.id] ?? ""} onChange={e => setDates({ ...dates, [r.id]: e.target.value })} style={{ width: "auto" }} />
        <button className="btn small" onClick={() => request(r)}>Request this trip</button><button className="btn small alt" onClick={() => save({ removeRoute: r.id }, "Route removed.")}>Remove</button></p>)}
      <form className="fm" onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); if (await save({ addRoute: Object.fromEntries(f) }, "Route saved.")) form.reset(); }}>
        <div className="row"><label>From (code)<input name="from" required maxLength={4} placeholder="BOM" /></label><label>To (code)<input name="to" required maxLength={4} placeholder="DXB" /></label><label>Passengers<input name="pax" type="number" min={1} max={99} required defaultValue={2} /></label></div>
        <button className="btn small alt" type="submit">Save route</button></form></section>
  </div>);
}
