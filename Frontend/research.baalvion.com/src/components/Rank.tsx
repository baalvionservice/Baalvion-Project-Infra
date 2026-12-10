'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { COUNTRIES, countryByCode } from '@/lib/countries';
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

// YouTube has no worldwide ranking: every search is for one country. This is the set we compare for a wide view.
const MAJOR = ['US', 'IN', 'GB', 'CA', 'AU', 'DE', 'BR', 'ID', 'MX', 'JP'];
const nameOf = (code: string) => countryByCode(code)?.name ?? code;
const groupKey = (t: Track) => `${t.q}|${t.language}|${t.target_id}`;

/** Where your videos and channels appear in YouTube search for the keywords you care about, day by day. */
export function RankTracking() {
  const [days, setDays] = useState(90);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<number | 'add' | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [mine, setMine] = useState<Opt[]>([]); const [rivals, setRivals] = useState<Opt[]>([]);
  const [form, setForm] = useState({ q: '', regions: ['US'] as string[], language: 'en', kind: 'video' as 'video' | 'connected' | 'tracked', ref: '' });

  // The country list closes like any menu: a click elsewhere, Escape, Done, or starting to track.
  const pickRef = useRef<HTMLDetailsElement>(null);
  const closePick = () => { if (pickRef.current) pickRef.current.open = false; };
  useEffect(() => {
    const away = (e: Event) => { if (!pickRef.current?.contains(e.target as Node)) closePick(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && pickRef.current?.open) { closePick(); pickRef.current.querySelector('summary')?.focus(); } };
    document.addEventListener('mousedown', away); document.addEventListener('focusin', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('focusin', away); document.removeEventListener('keydown', esc); };
  }, []);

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
  // One tracker per country, so each keeps its own history.
  const add = async (e: FormEvent) => {
    e.preventDefault();
    closePick();
    const ref = form.kind === 'video' ? form.ref : Number(form.ref);
    setBusy('add'); setNote(''); setError('');
    let added = 0; let problem = '';
    try {
      for (const region of form.regions) {
        await authed('/api/account/rank', { method: 'POST', body: JSON.stringify({ q: form.q, region, language: form.language, kind: form.kind, ref }) });
        added += 1;
      }
      setNote(`Added for ${added} ${added === 1 ? 'country' : 'countries'}. Press “Check now” to record the first position.`);
      setForm((f) => ({ ...f, q: '', ref: '' }));
    } catch (err) {
      problem = `${err instanceof Error ? err.message : 'That did not work. Try again.'}${added ? ` ${added} of ${form.regions.length} countries were added.` : ''}`;
    }
    await load(); setBusy(null);
    if (problem) setError(problem);
  };
  const checkAll = async (tracks: Track[]) => {
    setBusy(tracks[0].id); setNote(''); setError('');
    let done = 0; let recent = 0; let problem = '';
    for (const t of tracks) {
      try { await authed(`/api/account/rank/${t.id}/check`, { method: 'POST', body: '{}' }); done += 1; }
      catch (err) {
        const message = err instanceof Error ? err.message : 'That did not work.';
        if (/hours ago/.test(message)) { recent += 1; continue; }
        problem = message; break;
      }
    }
    await load(); setBusy(null);
    if (problem) setError(done ? `${problem} ${done} of ${tracks.length} countries were checked first.` : problem);
    else setNote(`Checked ${done} ${done === 1 ? 'country' : 'countries'}.${recent ? ` ${recent} were checked a few hours ago and were left as they are.` : ''}`);
  };
  const toggle = (code: string) => setForm((f) => ({ ...f, regions: f.regions.includes(code) ? f.regions.filter((c) => c !== code) : [...f.regions, code] }));
  const left = data ? data.limit - data.used : 0;

  const items = data?.items ?? [];
  const groups = [...items.reduce((m, t) => m.set(groupKey(t), [...(m.get(groupKey(t)) ?? []), t]), new Map<string, Track[]>()).values()];
  const targets = form.kind === 'connected' ? mine : form.kind === 'tracked' ? rivals : [];

  const full = data ? left <= 0 : false;
  const chosen = form.regions.length === 0 ? 'Choose countries' : form.regions.length <= 2 ? form.regions.map(nameOf).join(', ') : `${form.regions.length} countries`;

  return (
    <div className="dash rk">
      <header className="rk-head">
        <div>
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Rank tracking</span></nav>
          <h1>Rank tracking</h1>
          <p className="muted">Your position in YouTube search, country by country.</p>
        </div>
        <div className="seg" role="group" aria-label="Date range">
          {[30, 90, 180, 365].map((r) => <button key={r} aria-pressed={days === r} onClick={() => setDays(r)}>{r} days</button>)}
        </div>
      </header>

      {data && !data.enabled && <p className="rk-banner" role="status">YouTube checks are not switched on on this server yet, so no new positions are recorded.</p>}
      {data && data.enabled && !data.auto && <p className="rk-banner" role="status">Automatic daily checks are off. Use “Check now” to record a position.</p>}
      {error && <p className="alert bad" role="alert">{error}</p>}
      {note && <p className="rk-banner ok" role="status">{note}</p>}

      <form className="dcard rk-add" onSubmit={add} aria-label="Track a keyword">
        <header>
          <h2>Track a keyword</h2>
          {data && <span className="rk-used">{data.used} of {data.limit} follows used</span>}
        </header>
        <div className="rk-fields">
          <label className="wide">Keyword<input required minLength={2} maxLength={80} value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} placeholder="e.g. budget travel" /></label>
          <label>Follow
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind, ref: '' })}>
              <option value="video">A video</option>
              <option value="connected">My channel</option>
              <option value="tracked">A competitor</option>
            </select>
          </label>
          {form.kind === 'video'
            ? <label className="wide">Video link<input required value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} placeholder="https://youtu.be/…" /></label>
            : <label className="wide">Channel
                <select required value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })}>
                  <option value="">{targets.length ? 'Choose…' : form.kind === 'connected' ? 'No connected channel yet' : 'No tracked channel yet'}</option>
                  {targets.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>
              </label>}
          <div className="rk-pick">
            <span>Countries</span>
            <details ref={pickRef}>
              <summary>{chosen}</summary>
              <div className="rk-pop">
                <p>
                  <button type="button" className="btn btn-sm" onClick={() => setForm({ ...form, regions: MAJOR })}>Major markets ({MAJOR.length})</button>
                  <button type="button" className="btn btn-sm btn-quiet" onClick={() => setForm({ ...form, regions: [] })}>Clear</button>
                  <button type="button" className="btn btn-sm btn-primary rk-done" onClick={closePick}>Done</button>
                </p>
                <ul>{COUNTRIES.map((c) => <li key={c.code}><label><input type="checkbox" checked={form.regions.includes(c.code)} onChange={() => toggle(c.code)} />{c.name}</label></li>)}</ul>
              </div>
            </details>
          </div>
          <label className="narrow">Language<input required pattern="[A-Za-z]{2}(-[A-Za-z]{2})?" maxLength={5} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value.toLowerCase() })} /></label>
          <button className="btn btn-primary" disabled={busy === 'add' || form.regions.length === 0 || full}>{busy === 'add' ? 'Adding…' : 'Start tracking'}</button>
        </div>
        {data && !full && form.regions.length > left && <p className="rk-hint">You have {left} follows left, so only the first {left} countries will be added.</p>}
        {full && <p className="rk-hint">You have used every follow on your plan. <Link href="/plan">See plans</Link> or remove one below.</p>}
        <details className="rk-how">
          <summary>How positions are measured</summary>
          <p>A position is the place in the first 50 results of a YouTube search at the moment of the check. A channel’s position is its best-placed video. YouTube changes results by viewer and country, and it has no single worldwide ranking, so compare the countries you care about and read the numbers as direction, not a promise. This is not search volume.</p>
          <p>Each country uses one follow, and each check uses one search from a shared daily allowance. The same keyword can be checked again after 6 hours.</p>
        </details>
      </form>

      {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
      {data && items.length === 0 && (
        <div className="dcard rk-empty">
          <b>No keywords tracked yet</b>
          <p>Add a keyword and one of your videos above to see where it ranks in each country.</p>
        </div>
      )}

      {groups.map((tracks) => {
        const first = tracks[0];
        const found = tracks.filter((t) => t.latest?.rank != null).sort((a, b) => a.latest!.rank! - b.latest!.rank!);
        const checked = tracks.filter((t) => t.latest).length;
        const sorted = [...tracks].sort((a, b) => (a.latest?.rank ?? 99) - (b.latest?.rank ?? 99));
        const shown = tracks.find((t) => t.id === pick) ?? sorted[0];
        const history = tracks.some((t) => t.points.length > 1);
        return (
          <section key={groupKey(first)} className="dcard rk-group" aria-label={`Positions for ${first.q}`}>
            <header>
              <div><h2>{first.q}</h2><p>{first.target_label}<span>{first.kind === 'video' ? 'Video' : 'Channel, best video'}</span></p></div>
              <button className="btn" disabled={busy !== null || !data?.enabled} onClick={() => checkAll(tracks)}>{tracks.some((t) => t.id === busy) ? 'Checking…' : tracks.length > 1 ? 'Check all countries' : 'Check now'}</button>
            </header>
            <dl className="ex-facts">
              <div><dt>Countries</dt><dd>{tracks.length}</dd></div>
              <div><dt>In the top 50</dt><dd>{checked ? `${found.length} of ${checked}` : '—'}</dd></div>
              <div><dt>In the top 10</dt><dd>{checked ? found.filter((t) => t.latest!.rank! <= 10).length : '—'}</dd></div>
              <div><dt>Best position</dt><dd>{found.length ? `#${found[0].latest!.rank}` : '—'}{found.length > 0 && <small>{nameOf(found[0].region)}</small>}</dd></div>
            </dl>
            <div className="twrap">
              <table className="ktable">
                <thead><tr><th scope="col">Country</th><th scope="col">Position</th><th scope="col">Best</th><th scope="col">Change</th><th scope="col">Last check</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {sorted.map((t) => {
                    const r = t.latest?.rank;
                    return (
                      <tr key={t.id} className={history && shown.id === t.id ? 'on' : ''}>
                        <th scope="row">{history ? <button className="linklike" aria-pressed={shown.id === t.id} onClick={() => setPick(t.id)}>{nameOf(t.region)}</button> : nameOf(t.region)}</th>
                        <td><span className={`rk-pos ${!t.latest ? 'none' : r == null ? 'out' : r <= 10 ? 'top' : 'mid'}`}>{t.latest ? label(t.latest.rank) : 'Not checked'}</span></td>
                        <td>{t.best == null ? '—' : `#${t.best}`}</td>
                        <td className={t.moved ? (t.moved > 0 ? 'up' : 'down') : ''}>{move(t.moved)}</td>
                        <td>{t.latest ? <Fresh at={t.latest.checked_at} label="Checked" /> : '—'}</td>
                        <td className="num"><button className="rk-remove" aria-label={`Remove ${nameOf(t.region)}`} title="Remove, with its history" disabled={busy !== null} onClick={() => call(t.id, `/api/account/rank/${t.id}/remove`, {}, 'Removed, with its history.')}>×</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {history ? (
              <div>
                <h3>Position over time: {nameOf(shown.region)}</h3>
                <RankChart points={shown.points} title={`Position for ${shown.q} in ${nameOf(shown.region)}`} />
              </div>
            ) : <p className="rk-hint">The chart over time appears after checks on two different days.</p>}
          </section>
        );
      })}
    </div>
  );
}
