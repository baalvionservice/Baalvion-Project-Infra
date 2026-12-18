"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/session";
import { day } from "../Fmt";

export type Traveller = { id: string; full_name: string; nationality: string; dob: string; passport_no: string; passport_expiry: string };
const soon = (d: string) => d <= new Date(Date.now() + 183 * 864e5).toISOString().slice(0, 10);

// Saved travellers: enter a passenger once, reuse them on every trip.
export default function Travellers({ token, onSaved }: { token: string; onSaved: (m: string) => void }) {
  const [list, setList] = useState<Traveller[] | null>(null);
  const load = useCallback(async () => { const r = await api<{ travellers: Traveller[] }>(token, "/api/member/travellers"); if (r.ok) setList(r.data.travellers); }, [token]);
  useEffect(() => { load(); }, [load]);
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget;
    const r = await api(token, "/api/member/travellers", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    onSaved(r.ok ? "Traveller saved." : r.data.error || "Could not save."); if (r.ok) { form.reset(); load(); }
  }
  async function remove(id: string) { const r = await api(token, `/api/member/travellers?id=${id}`, { method: "DELETE" }); onSaved(r.ok ? "Traveller removed." : r.data.error || "Could not remove."); load(); }
  return (<div>
    {list && list.length === 0 && <p className="muted">No saved travellers yet. Save the people you fly with, then add them to any trip in one click.</p>}
    {list && list.map(p => <p key={p.id} style={{ margin: "6px 0", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}><b>{p.full_name}</b>
      <span className="muted">{p.nationality} · passport {p.passport_no} · expires {day(p.passport_expiry)}</span>{soon(p.passport_expiry) && <span className="pill warn">expires within 6 months</span>}
      <button className="btn small alt" onClick={() => remove(p.id)}>Remove</button></p>)}
    <form className="fm" onSubmit={add}>
      <div className="row"><label>Full name as on passport<input name="full_name" required maxLength={100} autoComplete="off" /></label><label>Nationality<input name="nationality" required maxLength={60} autoComplete="off" /></label></div>
      <div className="row"><label>Date of birth<input name="dob" type="date" required /></label><label>Passport expiry<input name="passport_expiry" type="date" required /></label></div>
      <label>Passport number<input name="passport_no" required maxLength={20} autoComplete="off" /></label>
      <button className="btn small" type="submit">Save traveller</button></form>
    <p className="muted" style={{ marginBottom: 0 }}>Passport details are used only to arrange your trips. You can remove a traveller at any time.</p>
  </div>);
}
