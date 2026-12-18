"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/session";
import { label, pillClass } from "./Fmt";

type Item = { id: string; created_at: string; category: string; detail: string; status: string; reply: string | null };
export default function ExtrasAdmin({ quoteId, token, canWrite, onDone }: { quoteId: string; token: string; canWrite: boolean; onDone: (m: string) => void }) {
  const [d, setD] = useState<{ items: Item[]; feedback: { rating: number; comment: string | null } | null } | null>(null);
  const load = useCallback(async () => { const r = await api<{ items: Item[]; feedback: { rating: number; comment: string | null } | null }>(token, `/api/admin/quotes/${quoteId}/extras`); if (r.ok) setD(r.data); }, [token, quoteId]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <p className="muted">Loading…</p>;
  async function set(item: Item, status: string, reply: string) { const r = await api(token, `/api/admin/quotes/${quoteId}/extras`, { method: "PATCH", body: JSON.stringify({ itemId: item.id, status, reply }) }); onDone(r.ok ? "Saved. The client was told." : r.data.error || "Failed."); load(); }
  return (<div className="pn-section">
    <section className="pn-card"><h2>Client extras</h2><p className="muted">Catering, ground transport, pets and special assistance the client asked for. Confirm or decline each one with a short note.</p>
      {d.items.length === 0 && <p className="muted">The client has not asked for any extras.</p>}
      {d.items.map(i => <form key={i.id} className="pn-leg" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); set(i, String(f.get("status")), String(f.get("reply") || "")); }}>
        <p style={{ margin: 0 }}><b>{label(i.category)}</b> <span className={pillClass(i.status === "confirmed" || i.status === "done" ? "accepted" : i.status === "declined" ? "declined" : "sent")}>{i.status}</span> <span className="muted">· {new Date(i.created_at).toLocaleString("en-GB")}</span><br />{i.detail}</p>
        {canWrite && <div className="pn-ctl"><label>Status<select name="status" defaultValue={i.status}><option value="requested">requested</option><option value="confirmed">confirmed</option><option value="done">done</option><option value="declined">declined</option></select></label><label>Note to the client<input name="reply" defaultValue={i.reply ?? ""} maxLength={500} /></label><button className="btn small" type="submit">Save</button></div>}
      </form>)}</section>
    <section className="pn-card"><h2>Client feedback</h2>{d.feedback ? <p style={{ margin: 0 }}><b style={{ color: "#b07d1e", fontSize: 22 }}>{"★".repeat(d.feedback.rating)}</b><span className="muted">{"★".repeat(5 - d.feedback.rating)}</span><br />{d.feedback.comment || <span className="muted">No comment.</span>}</p> : <p className="muted" style={{ margin: 0 }}>No feedback yet. Clients can rate a trip once it is marked completed.</p>}</section>
  </div>);
}
