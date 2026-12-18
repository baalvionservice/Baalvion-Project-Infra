"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/session";

const TOPICS: [string, string, string][] = [
  ["offers", "New offers", "When your broker sends you an offer."],
  ["messages", "Messages", "When your broker replies to you."],
  ["trips", "Trip updates", "When your itinerary is published or changes."],
];

export default function Notifications({ token, onSaved }: { token: string; onSaved: (m: string) => void }) {
  const [n, setN] = useState<Record<string, boolean> | null>(null);
  useEffect(() => { api<{ prefs: { notify: Record<string, boolean> } }>(token, "/api/member/preferences").then(r => r.ok && setN(r.data.prefs.notify)); }, [token]);
  if (!n) return <p className="muted">Loading…</p>;
  async function toggle(k: string, v: boolean) {
    const prev = n; setN({ ...n!, [k]: v });
    const r = await api(token, "/api/member/preferences", { method: "PUT", body: JSON.stringify({ notify: { [k]: v } }) });
    if (!r.ok) { setN(prev); onSaved(r.data.error || "Could not save."); } else onSaved("Email preferences saved.");
  }
  return (<div>
    {TOPICS.map(([k, t, d]) => <label key={k} className="pn-switch"><input type="checkbox" checked={!!n[k]} onChange={e => toggle(k, e.target.checked)} /><span><b>{t}</b><br /><span className="muted">{d}</span></span></label>)}
    <p className="muted" style={{ marginBottom: 0 }}>Payment requests and account messages are always sent, so you never miss a payment or a security notice. Everything stays in your member area either way.</p>
  </div>);
}
