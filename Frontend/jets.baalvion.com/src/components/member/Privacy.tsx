"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/session";

type View = { ts: string; request: string }; type Visit = { ts: string; detail: string | null };
// Your data, your control: download it, see who opened your passport details, erase what we no longer need, or ask us to close your account.
export default function Privacy({ token, onDone }: { token: string; onDone: (m: string) => void }) {
  const [views, setViews] = useState<View[] | null>(null); const [visits, setVisits] = useState<Visit[]>([]); const [confirm, setConfirm] = useState<"" | "erase" | "delete">("");
  useEffect(() => { api<{ views: View[]; visits: Visit[] }>(token, "/api/member/privacy/access-log").then(r => { if (r.ok) { setViews(r.data.views); setVisits(r.data.visits); } }); }, [token]);
  async function download() {
    const r = await fetch("/api/member/privacy/export", { headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) return onDone("Could not prepare your data. Please try again.");
    const a = document.createElement("a"); a.href = URL.createObjectURL(await r.blob()); a.download = "baalvion-jets-my-data.json"; a.click(); URL.revokeObjectURL(a.href); onDone("Your data was downloaded.");
  }
  async function erase() { setConfirm(""); const r = await api<{ savedTravellers: number; passengers: number }>(token, "/api/member/privacy/erase", { method: "POST" }); onDone(r.ok ? `Erased ${r.data.savedTravellers} saved traveller(s) and ${r.data.passengers} passenger record(s) from closed trips.` : r.data.error || "Failed."); }
  async function del() { setConfirm(""); const r = await api(token, "/api/member/privacy/delete-request", { method: "POST" }); onDone(r.ok ? "We received your request and will reply by email." : r.data.error || "Failed."); }
  return (<div className="pn-section">
    <section className="pn-card"><h2>Recent sign-ins</h2><p className="muted">The last times this member area was opened with your account. If you do not recognise one, change your password and tell us.</p>{visits.length === 0 ? <p className="muted">No history yet.</p> : <div className="tblwrap"><table className="tbl"><thead><tr><th>When</th><th>Device</th></tr></thead><tbody>{visits.map((v, i) => <tr key={i}><td>{new Date(v.ts).toLocaleString("en-GB")}</td><td>{v.detail}</td></tr>)}</tbody></table></div>}</section>
    <section className="pn-card"><h2>Download my data</h2><p className="muted">Everything we hold about you in one file: your details, requests, offers, payments, messages, passengers and saved travellers.</p><button className="btn small" onClick={download}>Download my data</button></section>
    <section className="pn-card"><h2>Who opened my passport details</h2><p className="muted">Each time someone on our team opened the passenger details of one of your trips.</p>
      {views === null ? <p className="muted">Loading…</p> : views.length === 0 ? <p className="pn-ok">✓ Nobody has opened them.</p> : <div className="tblwrap"><table className="tbl"><thead><tr><th>When</th><th>Trip request</th></tr></thead><tbody>{views.map((v, i) => <tr key={i}><td>{new Date(v.ts).toLocaleString("en-GB")}</td><td>{v.request}</td></tr>)}</tbody></table></div>}</section>
    <section className="pn-card"><h2>Erase passport details</h2><p className="muted">Removes all your saved travellers and the passengers on finished or closed trips. Trips still in progress keep theirs, because the operator needs them. Booking and payment records are kept, as the law requires.</p>
      {confirm === "erase" ? <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><b>Erase now? This cannot be undone.</b><button className="btn small" onClick={erase}>Yes, erase</button><button className="btn small alt" onClick={() => setConfirm("")}>Cancel</button></p> : <button className="btn small alt" onClick={() => setConfirm("erase")}>Erase passport details</button>}</section>
    <section className="pn-card"><h2>Close my account</h2><p className="muted">A person on our team will confirm by email and delete your account and data, keeping only the records the law requires.</p>
      {confirm === "delete" ? <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><b>Send the request?</b><button className="btn small" onClick={del}>Yes, send</button><button className="btn small alt" onClick={() => setConfirm("")}>Cancel</button></p> : <button className="btn small alt" onClick={() => setConfirm("delete")}>Ask us to close my account</button>}</section>
  </div>);
}
