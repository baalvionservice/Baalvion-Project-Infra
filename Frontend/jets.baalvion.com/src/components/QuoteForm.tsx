"use client";
import { useState } from "react";
import { destinations, categories } from "@/content";
import AirportPicker from "@/components/AirportPicker";
import type { Airport } from "@/lib/airports";

type Leg = { from: Airport | null; to: Airport | null; date: string };
const empty = (): Leg => ({ from: null, to: null, date: "" });
const today = () => new Date().toISOString().slice(0, 10);

export default function QuoteForm() {
  const [trip, setTrip] = useState<"One way" | "Return" | "Multi-city">("One way");
  const [legs, setLegs] = useState<Leg[]>([empty()]);
  const [ret, setRet] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  const upd = (i: number, p: Partial<Leg>) => setLegs(l => l.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setMsg("");
    const f = new FormData(e.currentTarget);
    if (legs.some(l => !l.from || !l.to)) return setMsg("Please choose both airports for every flight.");
    if (legs.some(l => l.from && l.to && l.from.code === l.to.code)) return setMsg("Departure and arrival must be different airports.");
    if (legs.some(l => !l.date || l.date < today())) return setMsg("Please choose a date from today onwards.");
    if (trip === "Return" && (!ret || ret < legs[0].date)) return setMsg("Please choose a return date on or after the departure date.");
    const all = trip === "Return" ? [...legs, { from: legs[0].to, to: legs[0].from, date: ret }] : legs;
    setState("sending");
    try {
      const r = await fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trip, legs: all.map(l => ({ from: l.from!.code, to: l.to!.code, date: l.date })), pax: f.get("pax"), category: f.get("category"),
          name: f.get("name"), email: f.get("email"), phone: f.get("phone"), notes: f.get("notes"), website: f.get("website") }) });
      setState(r.ok ? "done" : "error");
    } catch { setState("error"); }
  }
  if (state === "done") return (
    <div className="card center"><h3>Thank you. A broker is on it.</h3><p className="muted">We will reply with options and all-in prices. You can also call or WhatsApp us on the number in the footer.</p>
      <button className="btn" onClick={() => { setState("idle"); setLegs([empty()]); setRet(""); }}>Plan another trip</button></div>);
  return (
    <form className="card" onSubmit={submit} noValidate>
      <div className="tabs">{(["One way", "Return", "Multi-city"] as const).map(t =>
        <button type="button" key={t} className={t === trip ? "on" : ""} onClick={() => { setTrip(t); if (t !== "Multi-city") setLegs(l => [l[0]]); }}>{t}</button>)}</div>
      {legs.map((l, i) => (
        <div className="row3" key={i}>
          <AirportPicker label={i ? `Flight ${i + 1}: from` : "From (any airport in the world)"} value={l.from} onChange={a => upd(i, { from: a })} placeholder={destinations[0].city + " (" + destinations[0].code + ")"} />
          <AirportPicker label="To (anywhere in the world)" value={l.to} onChange={a => upd(i, { to: a })} />
          <label>Date<input type="date" min={today()} value={l.date} onChange={e => upd(i, { date: e.target.value })} /></label>
        </div>))}
      {trip === "Return" && <div className="row3"><label>Return date<input type="date" min={legs[0].date || today()} value={ret} onChange={e => setRet(e.target.value)} /></label></div>}
      {trip === "Multi-city" && <button type="button" className="link" onClick={() => setLegs(l => [...l, { ...empty(), from: l[l.length - 1].to }])}>+ Add another flight</button>}
      <div className="row2">
        <label>Passengers<select name="pax">{Array.from({ length: 19 }, (_, i) => <option key={i}>{i + 1}</option>)}</select></label>
        <label>Aircraft category<select name="category"><option>No preference</option>{categories.map(c => <option key={c.name}>{c.name} ({c.seats})</option>)}</select></label>
      </div>
      <div className="row2">
        <label>Name<input name="name" required autoComplete="name" /></label>
        <label>Phone or WhatsApp<input name="phone" required type="tel" autoComplete="tel" /></label>
      </div>
      <label>Email (optional)<input name="email" type="email" autoComplete="email" /></label>
      <input name="website" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: "-9999px" }} aria-hidden="true" />
      <label>Notes (optional)<textarea name="notes" rows={3} placeholder="Luggage, pets, catering, special requests" /></label>
      <button className="btn" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send request →"}</button>
      {(msg || state === "error") && <p className="err" role="alert">{msg || "Something went wrong. Please try again or call us."}</p>}
      <p className="fine">We use your details only to prepare your quote. Quotes are subject to operator confirmation.</p>
    </form>);
}
