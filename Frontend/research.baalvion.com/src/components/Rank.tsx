'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { Fresh } from './Fresh';

interface Point { day: string; rank: number | null }
interface Track {
  id: number; q: string; region: string; language: string; kind: 'video' | 'channel'; target_id: string; target_label: string;
  latest: { day: string; rank: number | null; checked_at: string } | null; best: number | null; moved: number | null; points: Point[];
}
interface Data { days: number; limit: number; used: number; enabled: boolean; auto: boolean; items: Track[] }
interface Opt { id: number; title: string }

const label = (r: number | null) => (r == null ? 'Not in top 50' : `#${r}`);

/** Position over time. 1 is the top of the chart; a hollow mark at the bottom means the target was not in the first 50 results that day. */
function RankChart({ points, title }: { points: Point[]; title: string }) {
  // Drawn at the real pixel width so text and marks keep their size on any screen.
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const set = () => setWidth(Math.max(280, Math.round(el.clientWidth)));
    set();
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => ro.disconnect();
  }, [points.length]);
  if (points.length === 0) return <div className="chart-empty">No check yet. The first position appears after the next check.</div>;
  const W = width; const H = 210; const L = 46; const R = 12; const T = 12; const B = 28;
  const MAXR = 50;
  const x = (i: number) => L + (points.length === 1 ? (W - L - R) / 2 : (i / (points.length - 1)) * (W - L - R));
  const y = (r: number | null) => T + (((r ?? MAXR + 4) - 1) / (MAXR + 3)) * (H - T - B);
  const runs: { i: number; r: number }[][] = []; let cur: { i: number; r: number }[] = [];
  points.forEach((p, i) => { if (p.rank == null) { if (cur.length) runs.push(cur); cur = []; } else cur.push({ i, r: p.rank }); });
  if (cur.length) runs.push(cur);
  const ticks = [1, 10, 25, 50];
  const every = Math.max(1, Math.ceil(points.length / 6));
  return (
  <div className="chart" ref={box}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" style={{ width: W, height: H }}
      aria-label={`${title}: ${points.map((p) => `${p.day} ${label(p.rank)}`).join(', ')}`}>
      {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 6} y={y(t) + 4} textAnchor="end" className="tick">#{t}</text></g>)}
      <line x1={L} x2={W - R} y1={y(null)} y2={y(null)} className="grid" strokeDasharray="3 4" />
      <text x={L - 6} y={y(null) + 4} textAnchor="end" className="tick">out</text>
      {points.map((p, i) => (i % every === 0 ? <text key={p.day} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i + every >= points.length ? 'end' : 'middle'} className="tick">{p.day.slice(5)}</text> : null))}
      {runs.map((run, k) => (run.length > 1 ? <polyline key={k} points={run.map((r) => `${x(r.i)},${y(r.r)}`).join(' ')} className="line" fill="none" /> : null))}
      {points.map((p, i) => (p.rank == null
        ? <circle key={p.day} cx={x(i)} cy={y(null)} r="4" fill="none" stroke="currentColor" opacity=".6"><title>{p.day}: not in the top 50</title></circle>
        : <circle key={p.day} cx={x(i)} cy={y(p.rank)} r="3.5" className="dot"><title>{p.day}: #{p.rank}</title></circle>))}
    </svg>
  </div>
  );
}

const move = (m: number | null) => (m == null ? '—' : m === 0 ? 'no change' : m > 0 ? `▲ up ${m}` : `▼ down ${-m}`);

/** Where your videos and channels appear in YouTube search for the keywords you care about, day by day. */
export function RankTracking() {
  const [days, setDays] = useState(90);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<number | 'add' | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [mine, setMine] = useState<Opt[]>([]); const [rivals, setRivals] = useState<Opt[]>([]);
  const [form, setForm] = useState({ q: '', region: 'US', language: 'en', kind: 'video' as 'video' | 'connected' | 'tracked', ref: '' });

  const load = useCallback(async () => {
    try { setData(await authed<Data>(`/api/account/rank?days=${days}`)); setError(''); } catch { setError('Could not load your rank tracking. Try again in a moment.'); }
  }, [days]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    authed<{ items: Opt[] }>('/api/account/channels').then((r) => setMine(r.items ?? []), () => setMine([]));
    authed<{ items: Opt[] }>('/api/account/tracked').then((r) => setRivals(r.items ?? []), () => setRivals([]));
  }, []);

  const call = async (id: number | 'add', path: string, body: unknown, done: string) => {
    setBusy(id); setNote(''); setError('');
    try { await authed(path, { method: 'POST', body: JSON.stringify(body) }); setNote(done); await load(); return true; }
    catch (err) { setError(err instanceof Error ? err.message : 'That did not work. Try again.'); return false; }
    finally { setBusy(null); }
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const ref = form.kind === 'video' ? form.ref : Number(form.ref);
    if (await call('add', '/api/account/rank', { q: form.q, region: form.region, language: form.language, kind: form.kind, ref }, 'Added. Its first position appears after the next check, or press Check now.')) setForm((f) => ({ ...f, q: '', ref: '' }));
  };

  const items = data?.items ?? [];
  const sel = items.find((t) => t.id === pick) ?? items.find((t) => t.points.length > 1) ?? items[0];
  const targets = form.kind === 'connected' ? mine : form.kind === 'tracked' ? rivals : [];

  return (
    <div className="dash">
      <header className="dhero">
        <div>
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Rank tracking</span></nav>
          <h1>Rank tracking</h1>
          <p className="muted">Where a video or channel appears in YouTube search for a keyword, checked once a day. This is the position in the first 50 results at the moment of each check. YouTube changes results by viewer and country, so use it for direction, not as a promise. It is not search volume.</p>
        </div>
        <div className="dhero-actions">
          <div className="seg" role="group" aria-label="Date range">
            {[30, 90, 180, 365].map((r) => <button key={r} aria-pressed={days === r} onClick={() => setDays(r)}>{r} days</button>)}
          </div>
        </div>
      </header>

      {data && !data.enabled && <p className="dempty" role="status">YouTube checks are not switched on on this server yet, so no new positions are recorded.</p>}
      {data && data.enabled && !data.auto && <p className="dempty" role="status">Automatic daily checks are off on this server. Press “Check now” to record a position.</p>}
      {error && <p className="dempty" role="alert">{error}</p>}
      {note && <p className="dempty" role="status">{note}</p>}

      <form className="dcard" onSubmit={add} aria-label="Follow a position">
        <h2>Follow a position <small className="muted">{data ? `${data.used} of ${data.limit} used on your plan` : ''}</small></h2>
        <div className="rankform">
          <label>Keyword<input required minLength={2} maxLength={80} value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} placeholder="e.g. budget travel" /></label>
          <label>Country<input required pattern="[A-Za-z]{2}" maxLength={2} value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value.toUpperCase() })} aria-describedby="rank-hint" /></label>
          <label>Language<input required pattern="[A-Za-z]{2}(-[A-Za-z]{2})?" maxLength={5} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value.toLowerCase() })} /></label>
          <label>Follow
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind, ref: '' })}>
              <option value="video">A video (paste link)</option>
              <option value="connected">My connected channel</option>
              <option value="tracked">A competitor I track</option>
            </select>
          </label>
          {form.kind === 'video'
            ? <label>Video link<input required value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} placeholder="https://youtu.be/…" /></label>
            : <label>Channel
                <select required value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })}>
                  <option value="">{targets.length ? 'Choose…' : form.kind === 'connected' ? 'No connected channel yet' : 'No tracked channel yet'}</option>
                  {targets.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>
              </label>}
          <button className="btn btn-primary" disabled={busy === 'add' || (data ? data.used >= data.limit : false)}>{busy === 'add' ? 'Adding…' : 'Add'}</button>
        </div>
        <p id="rank-hint" className="muted">Country is a two-letter code such as US, IN or GB. A channel’s position is its best-placed video. “Not in top 50” means none of the first 50 results; it does not mean YouTube has no result for you. Each check is a YouTube search that uses 100 units of a shared daily allowance, so “Check now” waits 6 hours between checks of the same keyword.</p>
        {data && data.used >= data.limit && <p className="muted">You have used every follow on your plan. <Link href="/plan">See plans</Link> or remove one below.</p>}
      </form>

      {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
      {data && items.length === 0 && <div className="dempty"><p>Nothing found. You are not following any positions yet. Add a keyword and one of your videos above.</p></div>}

      {sel && (
        <section className="dcard">
          <h2>{sel.q} <small className="muted">{sel.region} · {sel.language} · {sel.target_label}</small></h2>
          <RankChart points={sel.points} title={`Position for ${sel.q}`} />
          <p className="muted">Top of the chart is #1. A hollow mark at the bottom means not in the first 50 results that day.</p>
        </section>
      )}

      {items.length > 0 && (
        <div className="twrap">
          <table className="ktable">
            <thead><tr><th scope="col">Keyword</th><th scope="col">Following</th><th scope="col" className="num">Position</th><th scope="col" className="num">Best</th><th scope="col">Change</th><th scope="col">Last check</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.id}>
                  <th scope="row"><button className="linklike" onClick={() => setPick(t.id)}>{t.q}</button><small>{t.region} · {t.language}</small></th>
                  <td>{t.target_label}<small>{t.kind === 'video' ? 'video' : 'channel (best video)'}</small></td>
                  <td className="num">{t.latest ? label(t.latest.rank) : '—'}</td>
                  <td className="num">{t.best == null ? '—' : `#${t.best}`}</td>
                  <td>{move(t.moved)}</td>
                  <td>{t.latest ? <Fresh at={t.latest.checked_at} label="Checked" /> : <small>Not checked yet</small>}</td>
                  <td className="num">
                    <button className="btn btn-sm" disabled={busy === t.id || !data?.enabled} onClick={() => call(t.id, `/api/account/rank/${t.id}/check`, {}, 'Position updated.')}>{busy === t.id ? 'Checking…' : 'Check now'}</button>{' '}
                    <button className="btn btn-sm btn-quiet" disabled={busy === t.id} onClick={() => call(t.id, `/api/account/rank/${t.id}/remove`, {}, 'Removed, with its history.')}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
