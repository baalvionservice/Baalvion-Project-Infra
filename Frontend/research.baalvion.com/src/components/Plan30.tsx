'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { COUNTRIES, languageFor } from '@/lib/countries';

interface PlanItem { id: number; title: string; kind: string; status: string; publish_on: string | null; tags: string[] }
interface Progress {
  start: string | null; starts: string[]; total: number; done: number; percent: number; overdue: number; by_status: Record<string, number>;
  weeks: { week: number; items: PlanItem[] }[]; note: string;
}
interface Made { created: number; credits_charged: number; credits_remaining: number; based_on: string; start: string }

const STATUSES = ['idea', 'scripting', 'production', 'review', 'scheduled', 'published', 'archived'];
const LABEL: Record<string, string> = { idea: 'Idea', scripting: 'Scripting', production: 'Production', review: 'Review', scheduled: 'Scheduled', published: 'Published', archived: 'Archived' };
const fmt = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : 'No date');
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

/** A 30-day publishing plan: made from a real search, saved as ordinary planner items, tracked by their status. */
export function Plan30({ workspaceId, edit, onOpen, onChanged }: { workspaceId: number; edit: boolean; onOpen: (id: number) => void; onChanged: () => void }) {
  const [p, setP] = useState<Progress | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [made, setMade] = useState<Made | null>(null);
  const load = useCallback((start?: string) => authed<Progress>(`/api/account/workspaces/${workspaceId}/plan30${start ? `?start=${start}` : ''}`).then(setP).catch(() => setP(null)), [workspaceId]);
  useEffect(() => { setMade(null); load(); }, [load]);

  async function make(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const region = String(f.get('region'));
    setBusy(true); setError(''); setMade(null);
    try {
      const r = await authed<Made>('/api/account/ai/plan30', { method: 'POST', body: JSON.stringify({ q: String(f.get('q')), region, language: languageFor(region), workspace_id: workspaceId, per_week: Number(f.get('per_week')), mode: String(f.get('mode')), start_on: String(f.get('start_on')) }) });
      setMade(r); await load(r.start); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not make the plan.'); } finally { setBusy(false); }
  }
  async function move(id: number, status: string) {
    try { await authed(`/api/account/content/${id}/move`, { method: 'POST', body: JSON.stringify({ status }) }); setError(''); await load(p?.start ?? undefined); onChanged(); } catch (err) { setError(err instanceof Error ? err.message : 'Could not move it.'); }
  }

  return (
    <div style={{ marginTop: 18 }}>
      {edit && (
        <section className="card" aria-labelledby="plan30-h">
          <h2 id="plan30-h" style={{ fontSize: 20, marginTop: 0 }}>Make a 30-day plan</h2>
          <p className="note">Pick a keyword and how often you can post. The plan is built from a real search for that keyword, one idea for each posting day, and added to this workspace as ideas with a checklist. The dates are yours to move; nothing here promises views.</p>
          <form className="form-grid" onSubmit={make} style={{ marginTop: 14 }}>
            <label>Keyword<input className="input" name="q" required minLength={2} maxLength={80} placeholder="stop overspending" /></label>
            <label>Country<select className="input" name="region" defaultValue="US">{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
            <label>Posts a week<select className="input" name="per_week" defaultValue="3">{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <label>Kind of video<select className="input" name="mode" defaultValue="any"><option value="any">Long videos and Shorts</option><option value="long">Long videos only</option><option value="shorts">Shorts only</option></select></label>
            <label>First day<input className="input" type="date" name="start_on" required defaultValue={tomorrow()} min={new Date().toISOString().slice(0, 10)} /></label>
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Planning…' : 'Make my plan'}</button>
          </form>
          {made && <p className="note" role="status" style={{ marginTop: 10 }}>Added {made.created} ideas to this workspace. {made.based_on} {made.credits_charged} credits used.</p>}
        </section>
      )}
      {error && <p role="alert" className="note" style={{ color: 'var(--danger, #b00020)', marginTop: 12 }}>{error}</p>}
      {!p ? <div className="skeleton" style={{ height: 80, marginTop: 14 }} /> : !p.start ? (
        <p className="note" style={{ marginTop: 16 }}>No 30-day plan in this workspace yet.</p>
      ) : (
        <section aria-labelledby="plan30-progress" style={{ marginTop: 18 }}>
          <h2 id="plan30-progress" style={{ fontSize: 20 }}>Plan starting {fmt(p.start)}</h2>
          {p.starts.length > 1 && <p><label>Plan <select className="input" value={p.start} onChange={(e) => load(e.target.value)}>{p.starts.map((s) => <option key={s} value={s}>Starting {fmt(s)}</option>)}</select></label></p>}
          <div className="tiles" style={{ marginTop: 10 }}>
            <div className="tile"><small>Published</small><b>{p.done} of {p.total}</b></div>
            <div className="tile"><small>Done</small><b>{p.percent}%</b></div>
            <div className="tile"><small>Behind schedule</small><b>{p.overdue}</b></div>
          </div>
          <div role="progressbar" aria-label="Plan progress" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100} style={{ height: 8, borderRadius: 4, background: 'var(--line)', marginTop: 12, overflow: 'hidden' }}><div style={{ width: `${p.percent}%`, height: '100%', background: 'var(--brand)' }} /></div>
          {p.weeks.map((w) => (
            <div key={w.week} style={{ marginTop: 18 }}>
              <h3 style={{ fontSize: 16 }}>Week {w.week}</h3>
              <ul style={{ paddingLeft: 0 }}>
                {w.items.map((i) => (
                  <li key={i.id} style={{ listStyle: 'none', padding: '8px 0', borderBottom: '1px solid var(--line)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <b style={{ minWidth: 110 }}>{fmt(i.publish_on)}</b>
                    <button className="btn btn-quiet" onClick={() => onOpen(i.id)} style={{ textAlign: 'left', flex: '1 1 220px', overflowWrap: 'anywhere' }}>{i.title}</button>
                    <span className="chip">{i.kind === 'short' ? 'Short' : 'Video'}</span>
                    {edit ? <select className="input" aria-label={`Status of ${i.title}`} value={i.status} onChange={(e) => move(i.id, e.target.value)}>{STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}</select> : <span className="chip">{LABEL[i.status]}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="note" style={{ marginTop: 12 }}>{p.note}</p>
        </section>
      )}
    </div>
  );
}
