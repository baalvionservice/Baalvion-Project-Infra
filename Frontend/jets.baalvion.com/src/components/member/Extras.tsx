"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/session";
import { label, pillClass } from "../Fmt";

type Item = { id: string; created_at: string; category: string; detail: string; status: string; reply: string | null };
type Fb = { rating: number; comment: string | null } | null;
export const CATS: [string, string][] = [["catering", "Catering"], ["ground_transport", "Ground transport"], ["pets", "Travelling with a pet"], ["special_assistance", "Special assistance"], ["other", "Something else"]];

// Extras for a confirmed trip, and a rating once it is completed.
export default function Extras({ id, token, booked, completed, onDone }: { id: string; token: string; booked: boolean; completed: boolean; onDone: (m: string) => void }) {
  const [items, setItems] = useState<Item[] | null>(null); const [fb, setFb] = useState<Fb>(null); const [stars, setStars] = useState(0);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api<{ items: Item[] }>(token, `/api/member/quotes/${id}/concierge`), api<{ feedback: Fb }>(token, `/api/member/quotes/${id}/feedback`)]);
    if (a.ok) setItems(a.data.items); if (b.ok) { setFb(b.data.feedback); setStars(b.data.feedback?.rating ?? 0); }
  }, [token, id]);
  useEffect(() => { load(); }, [load]);
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const r = await api(token, `/api/member/quotes/${id}/concierge`, { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    onDone(r.ok ? "Sent. Your broker will confirm it here." : r.data.error || "Could not send."); if (r.ok) { form.reset(); load(); }
  }
  async function rate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const r = await api(token, `/api/member/quotes/${id}/feedback`, { method: "PUT", body: JSON.stringify({ rating: stars, comment: new FormData(e.currentTarget).get("comment") }) });
    onDone(r.ok ? "Thank you for your feedback." : r.data.error || "Could not save."); if (r.ok) load();
  }
  return (<div className="pn-section">
    <section className="pn-card"><h2>Extras for this trip</h2><p className="muted">Catering, a car at the airport, a pet on board, special assistance. Tell us and your broker will arrange it.</p>
      {items && items.length === 0 && <p className="muted">Nothing requested yet.</p>}
      {items && items.map(i => <p key={i.id} style={{ margin: "8px 0" }}><b>{label(i.category)}</b> <span className={pillClass(i.status === "confirmed" || i.status === "done" ? "accepted" : i.status === "declined" ? "declined" : "sent")}>{i.status}</span><br />{i.detail}{i.reply && <><br /><span className="muted">Your broker: {i.reply}</span></>}</p>)}
      {booked && !completed && <form className="fm" onSubmit={add}><label>What do you need<select name="category" required>{CATS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label>Details<input name="detail" required maxLength={1000} placeholder="For example: vegetarian menu for 4, car for 6 people at 08:00" /></label><button className="btn small" type="submit">Send request</button></form>}
      {!booked && <p className="muted" style={{ marginBottom: 0 }}>You can add extras after you accept an offer.</p>}</section>
    {completed && <section className="pn-card"><h2>How was your trip?</h2><form className="fm" onSubmit={rate}>
      <div role="radiogroup" aria-label="Rating" style={{ display: "flex", gap: 6 }}>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} out of 5`} onClick={() => setStars(n)} style={{ fontSize: 28, background: "none", border: 0, cursor: "pointer", color: n <= stars ? "#b07d1e" : "#cfc8b8" }}>★</button>)}</div>
      <label>Comments (optional)<input name="comment" defaultValue={fb?.comment ?? ""} maxLength={1000} /></label>
      <button className="btn small" type="submit" disabled={!stars}>{fb ? "Update my feedback" : "Send feedback"}</button></form></section>}
  </div>);
}
