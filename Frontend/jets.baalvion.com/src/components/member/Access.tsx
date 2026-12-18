"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/session";

type Given = { id: string; email: string; access: "view" | "manage" };
// Give an assistant or family office access to your account. They can never accept offers, pay, or see passport numbers.
export default function Access({ token, onDone }: { token: string; onDone: (m: string) => void }) {
  const [list, setList] = useState<Given[] | null>(null);
  const load = useCallback(async () => { const r = await api<{ given: Given[] }>(token, "/api/member/delegates"); if (r.ok) setList(r.data.given); }, [token]);
  useEffect(() => { load(); }, [load]);
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const r = await api<{ emailed?: boolean }>(token, "/api/member/delegates", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    onDone(r.ok ? (r.data.emailed ? "Access given. We emailed them." : "Access given.") : r.data.error || "Could not save."); if (r.ok) { form.reset(); load(); }
  }
  async function remove(id: string) { const r = await api(token, `/api/member/delegates?id=${id}`, { method: "DELETE" }); onDone(r.ok ? "Access removed." : r.data.error || "Failed."); load(); }
  return (<div>
    <p className="muted" style={{ marginTop: 0 }}>For a personal assistant or a family office. They sign in with their own email address and see your requests, offers, payments and itineraries. They can never accept an offer, make a payment, change your details or see passport numbers. You can remove access at any time.</p>
    {list && list.length === 0 && <p className="muted">Nobody has access yet.</p>}
    {list && list.map(g => <p key={g.id} style={{ margin: "6px 0", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}><b>{g.email}</b><span className="pill">{g.access === "manage" ? "can also message your broker" : "view only"}</span><button className="btn small alt" onClick={() => remove(g.id)}>Remove access</button></p>)}
    <form className="fm" onSubmit={add}><div className="row"><label>Their email address<input name="email" type="email" required maxLength={120} /></label>
      <label>What they can do<select name="access" defaultValue="view"><option value="view">View only</option><option value="manage">View and message my broker</option></select></label></div>
      <button className="btn small" type="submit">Give access</button></form>
  </div>);
}
