'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';

const short = (n: number | null | undefined) => (n == null ? '—' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(Math.round(n)));
const msg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

interface Row { id: number; name: string; own_title: string | null; keywords: number; competitors: number; workspace_id: number | null }
interface Detail {
  id: number; name: string; connection_id: number | null; channel_id: number | null; workspace_id: number | null;
  own_channel: null | { kind: 'connected'; title: string; synced: boolean; views?: number; views_change?: number | null; subs_net?: number; watch_hours?: number; days?: number } | { kind: 'tracked'; title: string; subs?: number | null; views_30d?: number; uploads_30d?: number; typical_views?: number };
  workspace: null | { id: number; name: string; items: number; by_status: Record<string, number> };
  competitors: { id: number; title: string; subs?: number | null; views_30d?: number; typical_views?: number }[];
  keywords: { average: number | null; items: { id: number; q: string; region: string; score: number | null; previous: number | null }[] };
}
interface Opt { id: number; label: string }

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <div className="kpi"><div className="kpi-label">{label}</div><div className="kpi-value">{value}</div>{sub && <div className="kpi-sub">{sub}</div>}</div>;
}

/** Projects group one channel with the keywords, competitors and workspace that belong to it. Numbers are stored ones; empty parts say so. */
export function Projects() {
  const [list, setList] = useState<{ limit: number; items: Row[] } | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(async () => {
    try { setList(await authed('/api/account/projects')); setError(''); } catch (e) { setError(msg(e, 'Could not load your projects.')); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const create = async (ev: FormEvent) => {
    ev.preventDefault(); if (!name.trim()) return;
    setBusy(true); setError('');
    try { const p = await authed<{ id: number }>('/api/account/projects', { method: 'POST', body: JSON.stringify({ name: name.trim() }) }); setName(''); await load(); setOpen(p.id); }
    catch (e) { setError(msg(e, 'Could not create the project.')); } finally { setBusy(false); }
  };

  if (open != null) return <ProjectDetail id={open} onBack={() => { setOpen(null); void load(); }} />;
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Projects</span></nav>
        <h1>Projects</h1>
        <p className="muted">One place per channel or client: its analytics, the keywords you watch for it, the competitors you compare it with, and its workspace.</p>
      </div></header>
      <form className="dcard pform" onSubmit={create}>
        <label>New project name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Travel channel" /></label>
        <button className="btn btn-primary" disabled={busy || !name.trim() || (list != null && list.items.length >= list.limit)}>Create project</button>
        {list && <p className="muted">{list.items.length} of {list.limit} projects on your plan.{list.items.length >= list.limit && <> <Link href="/plan">Upgrade for more.</Link></>}</p>}
      </form>
      {error && <p className="dempty" role="alert">{error}</p>}
      {!list && !error && <div className="skeleton" style={{ height: 160 }} />}
      {list && list.items.length === 0 && <div className="dempty"><p>Nothing found. Create your first project above, then attach a channel, keywords and competitors.</p></div>}
      {list && list.items.length > 0 && (
        <div className="twrap"><table className="ktable">
          <thead><tr><th scope="col">Project</th><th scope="col">Channel</th><th scope="col" className="num">Keywords</th><th scope="col" className="num">Competitors</th><th scope="col"><span className="sr">Open</span></th></tr></thead>
          <tbody>{list.items.map((p) => (
            <tr key={p.id}><th scope="row">{p.name}</th><td>{p.own_title ?? <span className="muted">none yet</span>}</td><td className="num">{p.keywords}</td><td className="num">{p.competitors}</td>
              <td className="num"><button className="btn btn-sm" onClick={() => setOpen(p.id)}>Open</button></td></tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
}

function ProjectDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [conns, setConns] = useState<Opt[]>([]); const [tracked, setTracked] = useState<Opt[]>([]); const [spaces, setSpaces] = useState<Opt[]>([]); const [saved, setSaved] = useState<Opt[]>([]);

  const load = useCallback(async () => {
    try { const x = await authed<Detail>(`/api/account/projects/${id}`); setD(x); setName(x.name); setError(''); } catch (e) { setError(msg(e, 'Could not open this project.')); }
  }, [id]);
  useEffect(() => {
    void load();
    authed<{ items: { id: number; title: string }[] }>('/api/account/channels').then((r) => setConns(r.items.map((c) => ({ id: c.id, label: c.title }))), () => {});
    authed<{ items: { id: number; title: string }[] }>('/api/account/tracked').then((r) => setTracked(r.items.map((c) => ({ id: c.id, label: c.title }))), () => {});
    authed<{ items: { id: number; name: string }[] }>('/api/account/workspaces').then((r) => setSpaces(r.items.map((c) => ({ id: c.id, label: c.name }))), () => {});
    authed<{ items: { id: number; q: string; region: string }[] }>('/api/account/saved').then((r) => setSaved(r.items.map((c) => ({ id: c.id, label: `${c.q} (${c.region})` }))), () => {});
  }, [load]);

  const post = async (path: string, body: unknown) => { setError(''); try { await authed(`/api/account/projects/${id}${path}`, { method: 'POST', body: JSON.stringify(body) }); await load(); } catch (e) { setError(msg(e, 'That did not work.')); } };
  const del = async () => { if (!window.confirm('Delete this project? Your keywords, channels and workspace are not deleted.')) return; try { await authed(`/api/account/projects/${id}/remove`, { method: 'POST', body: '{}' }); onBack(); } catch (e) { setError(msg(e, 'Could not delete.')); } };
  const pick = (v: string) => (v ? Number(v) : null);

  if (!d) return <div className="dash">{error ? <p className="dempty" role="alert">{error}</p> : <div className="skeleton" style={{ height: 200 }} />}<button className="btn" onClick={onBack}>Back to projects</button></div>;
  const o = d.own_channel; const inKw = new Set(d.keywords.items.map((k) => k.id)); const inRv = new Set(d.competitors.map((c) => c.id));
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><button className="linklike" onClick={onBack}>Projects</button><span aria-hidden="true"> › </span><span>{d.name}</span></nav>
        <h1>{d.name}</h1>
      </div>
        <div className="dhero-actions">
          <input aria-label="Project name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <button className="btn" disabled={!name.trim() || name.trim() === d.name} onClick={() => post('', { name: name.trim() })}>Rename</button>
          <button className="btn btn-quiet" onClick={del}>Delete</button>
        </div></header>
      {error && <p className="dempty" role="alert">{error}</p>}

      <section className="dcard pform">
        <h2>Channel</h2>
        {!o && <p className="muted">No channel attached. Pick one of your connected channels, or a tracked channel, below.</p>}
        {o?.kind === 'connected' && (o.synced
          ? <div className="pkpis"><Kpi label={`Views, last ${o.days} days`} value={short(o.views)} sub={o.views_change == null ? 'no earlier period stored' : `${o.views_change > 0 ? '+' : ''}${o.views_change}% vs the 28 days before`} /><Kpi label="Net subscribers" value={`${(o.subs_net ?? 0) > 0 ? '+' : ''}${o.subs_net}`} /><Kpi label="Watch hours" value={String(o.watch_hours)} /></div>
          : <p className="muted">{o.title} is connected, but no analytics have synced yet. <Link href="/channels">Open My channels</Link> to sync.</p>)}
        {o?.kind === 'tracked' && <div className="pkpis"><Kpi label="Subscribers" value={short(o.subs)} sub="public number" /><Kpi label="Views, 30 days" value={short(o.views_30d)} /><Kpi label="Uploads, 30 days" value={String(o.uploads_30d ?? '—')} /><Kpi label="Typical views" value={short(o.typical_views)} /></div>}
        {o && <p className="muted">{o.title}{o.kind === 'connected' && <> · <Link href="/audit">Run the channel audit</Link></>}</p>}
        <label>Connected channel<select value={d.connection_id ?? ''} onChange={(e) => post('', { connection_id: pick(e.target.value) })}><option value="">None</option>{conns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
        <label>Or a tracked channel<select value={d.channel_id ?? ''} onChange={(e) => post('', { channel_id: pick(e.target.value) })}><option value="">None</option>{tracked.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      </section>

      <section className="dcard pform">
        <h2>Keywords {d.keywords.average != null && <small className="muted">average score {d.keywords.average}</small>}</h2>
        {d.keywords.items.length === 0 ? <p className="muted">Nothing found. Attach saved keywords to watch them for this project.</p> : (
          <ul>{d.keywords.items.map((k) => <li key={k.id}>{k.q} <small className="muted">{k.region}</small> {k.score != null ? <strong>{k.score}</strong> : <span className="muted">not checked</span>}{k.score != null && k.previous != null && <small> ({k.score - k.previous > 0 ? '+' : ''}{k.score - k.previous})</small>} <button className="linklike" onClick={() => post('/items/remove', { kind: 'keyword', ref_id: k.id })}>remove</button></li>)}</ul>)}
        <label>Add a saved keyword<select value="" onChange={(e) => e.target.value && post('/items', { kind: 'keyword', ref_id: Number(e.target.value) })}><option value="">Choose…</option>{saved.filter((s) => !inKw.has(s.id)).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        {saved.length === 0 && <p className="muted">You have no saved keywords yet. <Link href="/explore">Open the keyword explorer</Link>.</p>}
      </section>

      <section className="dcard pform">
        <h2>Competitors</h2>
        {d.competitors.length === 0 ? <p className="muted">Nothing found. Attach channels you track to compare against.</p> : (
          <div className="twrap"><table className="ktable"><thead><tr><th scope="col">Channel</th><th scope="col" className="num">Subscribers</th><th scope="col" className="num">Views, 30 days</th><th scope="col" className="num">Typical views</th><th scope="col"><span className="sr">Remove</span></th></tr></thead>
            <tbody>{d.competitors.map((c) => <tr key={c.id}><th scope="row">{c.title}</th><td className="num">{short(c.subs)}</td><td className="num">{short(c.views_30d)}</td><td className="num">{short(c.typical_views)}</td><td className="num"><button className="btn btn-sm" onClick={() => post('/items/remove', { kind: 'competitor', ref_id: c.id })}>Remove</button></td></tr>)}</tbody></table></div>)}
        <label>Add a tracked channel<select value="" onChange={(e) => e.target.value && post('/items', { kind: 'competitor', ref_id: Number(e.target.value) })}><option value="">Choose…</option>{tracked.filter((s) => !inRv.has(s.id)).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        {tracked.length === 0 && <p className="muted">You track no channels yet. <Link href="/account">Track a channel</Link>.</p>}
      </section>

      <section className="dcard pform">
        <h2>Workspace</h2>
        {d.workspace ? <p>{d.workspace.name}: {d.workspace.items} item{d.workspace.items === 1 ? '' : 's'}{Object.keys(d.workspace.by_status).length > 0 && <> ({Object.entries(d.workspace.by_status).map(([s, n]) => `${n} ${s}`).join(', ')})</>} · <Link href="/workspace">Open workspace</Link></p> : <p className="muted">No workspace attached.</p>}
        <label>Workspace<select value={d.workspace_id ?? ''} onChange={(e) => post('', { workspace_id: pick(e.target.value) })}><option value="">None</option>{spaces.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      </section>
    </div>
  );
}
