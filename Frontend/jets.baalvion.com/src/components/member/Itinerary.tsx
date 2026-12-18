"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/session";
import { buildIcs, type Itinerary as It } from "@/lib/itinerary";
import { label } from "../Fmt";

const when = (t: string) => { const [d, h] = t.split("T"); return `${new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })}, ${h}`; };
const tone = (s: string) => s === "cancelled" ? "pill bad" : s === "delayed" ? "pill warn" : s === "scheduled" ? "pill" : "pill ok";

export default function Itinerary({ id, token }: { id: string; token: string }) {
  const [it, setIt] = useState<It | null | undefined>(undefined);
  useEffect(() => { api<{ itinerary: It | null }>(token, `/api/member/quotes/${id}/itinerary`).then(r => setIt(r.ok ? r.data.itinerary : null)); }, [id, token]);
  if (it === undefined) return <p className="muted">Loading…</p>;
  if (!it) return <div className="pn-empty"><h3>Your itinerary is not ready yet</h3><p>Once your trip is confirmed, your broker publishes the flight times, aircraft, crew and ground contact here. You will get an email.</p></div>;
  function download() {
    const blob = new Blob([buildIcs(id, it!.legs)], { type: "text/calendar" }); const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `baalvion-jets-${id}.ics`; a.click(); URL.revokeObjectURL(a.href);
  }
  return (<div className="pn-section">
    <p className="muted" style={{ margin: 0 }}>All times are local to each airport. Last updated {new Date(it.updated_at!).toLocaleString("en-GB")}.</p>
    {it.legs.map((l, i) => (<section key={i} className="pn-card"><div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><h2 style={{ margin: 0 }}>{l.from} → {l.to}</h2><span className={tone(l.status)}>{label(l.status)}</span></div>
      <div className="offer" style={{ background: "transparent", border: 0, padding: 0 }}><dl>
        <dt>Departs</dt><dd>{when(l.departs)}</dd>{l.arrives && <><dt>Arrives</dt><dd>{when(l.arrives)}</dd></>}
        {l.aircraft && <><dt>Aircraft</dt><dd>{l.aircraft}{l.tail ? ` (${l.tail})` : ""}</dd></>}
        {l.crew && <><dt>Crew</dt><dd>{l.crew}</dd></>}
        {l.ground && <><dt>Ground contact</dt><dd>{l.ground}</dd></>}
        {l.notes && <><dt>Notes</dt><dd>{l.notes}</dd></>}</dl></div></section>))}
    <p style={{ margin: 0 }}><button className="btn small" onClick={download}>Add to my calendar (.ics)</button> <button className="btn small alt" onClick={() => window.print()}>Print</button></p>
  </div>);
}
