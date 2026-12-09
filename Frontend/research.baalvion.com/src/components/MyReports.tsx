'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { short } from '@/lib/format';
import { LineChart, type Point } from './Charts';
import { Fresh } from './Fresh';

/* My reports. A saved report is only a list of widgets; the numbers are read live from your own account when it opens, so a report can never show
   something the app does not hold. Nothing is emailed or scheduled: we do not send reports by email. */

type WidgetId = 'kpis' | 'keyword_trend' | 'keyword_table' | 'channel_views' | 'competitors' | 'rank_positions' | 'top_videos';
interface Report { id: number; name: string; template: string | null; widgets: WidgetId[]; updated_at: string }
interface Catalog { limit: number; widgets: WidgetId[]; templates: Record<string, WidgetId[]>; items: Report[] }

const WIDGET_LABEL: Record<WidgetId, { name: string; about: string }> = {
  kpis: { name: 'Key numbers', about: 'Saved keywords, average opportunity score, channel views, subscribers and watch hours (last 30 days).' },
  keyword_trend: { name: 'Keyword score trend', about: 'Average opportunity score of your saved keywords over time.' },
  keyword_table: { name: 'Keyword table', about: 'Every saved keyword with its latest score and change.' },
  channel_views: { name: 'Channel views', about: 'Daily views of your connected channels from YouTube Analytics.' },
  competitors: { name: 'Competitors', about: 'Public numbers for channels you track.' },
  rank_positions: { name: 'Rank positions', about: 'Where your tracked videos and channels appear in YouTube search.' },
  top_videos: { name: 'Top videos', about: 'Best recent videos from channels you track.' },
};
const TEMPLATE_LABEL: Record<string, { name: string; about: string }> = {
  keyword_progress: { name: 'Keyword progress', about: 'How the topics you saved are scoring and moving.' },
  competitor_snapshot: { name: 'Competitor snapshot', about: 'Where channels you track stand and what is working for them.' },
  channel_performance: { name: 'Channel performance', about: 'Your own views, subscribers and search positions.' },
};

interface Dash {
  keywords: { total: number; average: number | null; average_change: number | null; trend: Point[]; items: { id: number; q: string; region: string; score: number | null; previous: number | null; checked_at: string | null }[] };
  channels: { connected: number; views: { total: number; change: number | null; series: Point[] }; subs: { total: number; change: number | null }; watch_hours: number };
}
interface Rival { id: number; title: string; subs: number | null; views_30d?: number; uploads_30d?: number; typical_views?: number | null; subs_gained?: number | null; checked_at: string | null }
interface RankData { items: { id: number; q: string; region: string; target_label: string; latest: { rank: number | null; checked_at: string } | null; best: number | null }[] }
interface TopVid { id: string; title: string; channel: string; views: number; views_per_day: number; published: string }

const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
function download(name: string, header: string[], rows: unknown[][]) {
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}
const stamp = () => new Date().toISOString().slice(0, 10);

function useLoad<T>(path: string | null) {
  const [s, set] = useState<{ data: T | null; error: boolean; path: string | null }>({ data: null, error: false, path });
  useEffect(() => {
    if (!path) return; let live = true;
    authed<T>(path).then((d) => live && set({ data: d, error: false, path }), () => live && set({ data: null, error: true, path }));
    return () => { live = false; };
  }, [path]);
  return s.path === path ? { data: s.data, error: s.error } : { data: null, error: false };
}

const Waiting = ({ error }: { error: boolean }) => (error ? <p className="dempty" role="alert">Could not load this part. Try again in a moment.</p> : <div className="skeleton" style={{ height: 120 }} />);
const pctText = (c: number | null) => (c == null ? 'no earlier period to compare' : `${c > 0 ? '+' : ''}${c}% vs earlier`);

function Widget({ id, dash, rivals, rank, top }: { id: WidgetId; dash: ReturnType<typeof useLoad<Dash>>; rivals: ReturnType<typeof useLoad<{ items: Rival[] }>>; rank: ReturnType<typeof useLoad<RankData>>; top: ReturnType<typeof useLoad<{ items: TopVid[] }>> }) {
  const d = dash.data;
  const title = <h2>{WIDGET_LABEL[id].name}</h2>;
  if (id === 'kpis') {
    return (
      <section className="dcard rep-w">{title}
        {!d ? <Waiting error={dash.error} /> : (
          <div className="kpis">
            <div className="kpi"><span className="kpi-label">Saved keywords</span><span className="kpi-value">{d.keywords.total}</span></div>
            <div className="kpi"><span className="kpi-label">Average opportunity</span><span className="kpi-value">{d.keywords.average ?? '—'}</span><span className="kpi-sub">{d.keywords.average_change == null ? 'no earlier check' : `${d.keywords.average_change > 0 ? '+' : ''}${d.keywords.average_change} vs earlier`}</span></div>
            <div className="kpi"><span className="kpi-label">Channel views</span><span className="kpi-value">{d.channels.connected ? short(d.channels.views.total) : '—'}</span><span className="kpi-sub">{d.channels.connected ? pctText(d.channels.views.change) : 'connect a channel'}</span></div>
            <div className="kpi"><span className="kpi-label">Net subscribers</span><span className="kpi-value">{d.channels.connected ? short(d.channels.subs.total) : '—'}</span><span className="kpi-sub">{d.channels.connected ? pctText(d.channels.subs.change) : 'connect a channel'}</span></div>
            <div className="kpi"><span className="kpi-label">Watch hours</span><span className="kpi-value">{d.channels.connected ? short(d.channels.watch_hours) : '—'}</span></div>
          </div>
        )}
      </section>
    );
  }
  if (id === 'keyword_trend') {
    return <section className="dcard rep-w">{title}{!d ? <Waiting error={dash.error} /> : <LineChart data={d.keywords.trend} label="Average opportunity score" empty="No checks in this period yet. Save a keyword and check it on two different days." zero={false} bridge />}</section>;
  }
  if (id === 'keyword_table') {
    return (
      <section className="dcard rep-w">{title}
        {!d ? <Waiting error={dash.error} /> : d.keywords.items.length === 0 ? <p className="dempty">Nothing found. You have no saved keywords yet.</p> : (
          <div className="twrap"><table className="ktable"><thead><tr><th scope="col">Keyword</th><th scope="col" className="num">Score</th><th scope="col" className="num">Change</th></tr></thead>
            <tbody>{d.keywords.items.map((k) => <tr key={k.id}><th scope="row">{k.q}<small>{k.region}</small></th><td className="num">{k.score ?? '—'}</td><td className="num">{k.score != null && k.previous != null ? `${k.score - k.previous > 0 ? '+' : ''}${k.score - k.previous}` : '—'}</td></tr>)}</tbody></table></div>
        )}
      </section>
    );
  }
  if (id === 'channel_views') {
    return <section className="dcard rep-w">{title}{!d ? <Waiting error={dash.error} /> : d.channels.connected === 0 ? <p className="dempty">Nothing found. Connect your channel to chart real views. <Link href="/channels">Connect YouTube</Link></p> : <LineChart data={d.channels.views.series} label="Daily channel views" empty="Your channel has not synced any days yet." />}</section>;
  }
  if (id === 'competitors') {
    const rows = [...(rivals.data?.items ?? [])].sort((a, b) => (b.views_30d ?? 0) - (a.views_30d ?? 0));
    return (
      <section className="dcard rep-w">{title}
        {!rivals.data ? <Waiting error={rivals.error} /> : rows.length === 0 ? <p className="dempty">Nothing found. You track no channels yet. <Link href="/account">Track a channel</Link></p> : (
          <div className="twrap"><table className="ktable"><thead><tr><th scope="col">Channel</th><th scope="col" className="num">Subscribers</th><th scope="col" className="num">Views, 30 days</th><th scope="col" className="num">Uploads</th><th scope="col">Updated</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.title}</th><td className="num">{short(r.subs)}</td><td className="num">{short(r.views_30d)}</td><td className="num">{r.uploads_30d ?? '—'}</td><td><Fresh at={r.checked_at} /></td></tr>)}</tbody></table></div>
        )}
      </section>
    );
  }
  if (id === 'rank_positions') {
    const rows = rank.data?.items ?? [];
    return (
      <section className="dcard rep-w">{title}
        {!rank.data ? <Waiting error={rank.error} /> : rows.length === 0 ? <p className="dempty">Nothing found. You track no search positions yet. <Link href="/rank">Open rank tracking</Link></p> : (
          <div className="twrap"><table className="ktable"><thead><tr><th scope="col">Keyword</th><th scope="col">Target</th><th scope="col" className="num">Latest</th><th scope="col" className="num">Best</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.q}<small>{r.region}</small></th><td>{r.target_label}</td><td className="num">{r.latest ? (r.latest.rank == null ? 'Not in top 50' : `#${r.latest.rank}`) : 'not checked'}</td><td className="num">{r.best == null ? '—' : `#${r.best}`}</td></tr>)}</tbody></table></div>
        )}
      </section>
    );
  }
  const vids = top.data?.items.slice(0, 10) ?? [];
  return (
    <section className="dcard rep-w">{title}
      {!top.data ? <Waiting error={top.error} /> : vids.length === 0 ? <p className="dempty">Nothing found. No recent videos from tracked channels in this period.</p> : (
        <div className="twrap"><table className="ktable"><thead><tr><th scope="col">Video</th><th scope="col">Channel</th><th scope="col" className="num">Views</th></tr></thead>
          <tbody>{vids.map((v) => <tr key={v.id}><th scope="row"><a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a></th><td>{v.channel}</td><td className="num">{short(v.views)}</td></tr>)}</tbody></table></div>
      )}
    </section>
  );
}

function ReportView({ report, onClose }: { report: Report; onClose: () => void }) {
  const has = (w: WidgetId) => report.widgets.includes(w);
  const dash = useLoad<Dash>(has('kpis') || has('keyword_trend') || has('keyword_table') || has('channel_views') ? '/api/account/dashboard?days=30' : null);
  const rivals = useLoad<{ items: Rival[] }>(has('competitors') ? '/api/account/tracked' : null);
  const rank = useLoad<RankData>(has('rank_positions') ? '/api/account/rank?days=30' : null);
  const top = useLoad<{ items: TopVid[] }>(has('top_videos') ? '/api/account/top-videos?days=90' : null);
  const csv = () => {
    const d = dash.data; const out: { name: string; header: string[]; rows: unknown[][] }[] = [];
    if (has('keyword_table') && d) out.push({ name: 'keywords', header: ['Keyword', 'Region', 'Score', 'Previous score'], rows: d.keywords.items.map((k) => [k.q, k.region, k.score, k.previous]) });
    if (has('competitors') && rivals.data) out.push({ name: 'competitors', header: ['Channel', 'Subscribers', 'Views 30 days', 'Uploads 30 days', 'Last checked'], rows: rivals.data.items.map((r) => [r.title, r.subs, r.views_30d, r.uploads_30d, r.checked_at]) });
    if (has('rank_positions') && rank.data) out.push({ name: 'rank', header: ['Keyword', 'Region', 'Target', 'Latest position', 'Best position'], rows: rank.data.items.map((r) => [r.q, r.region, r.target_label, r.latest?.rank ?? 'not in top 50', r.best]) });
    if (has('top_videos') && top.data) out.push({ name: 'top-videos', header: ['Video', 'Channel', 'Views', 'Views per day', 'Published'], rows: top.data.items.map((v) => [v.title, v.channel, v.views, v.views_per_day, v.published]) });
    if (has('channel_views') && d) out.push({ name: 'channel-views', header: ['Day', 'Views'], rows: d.channels.views.series.map((p) => [p.day, p.value]) });
    if (!out.length) return alert('This report has no table to export. Use Print or save as PDF.');
    for (const o of out) download(`${report.name.replace(/[^\w-]+/g, '-').toLowerCase()}-${o.name}-${stamp()}.csv`, o.header, o.rows);
  };
  return (
    <div className="rep-view">
      <header className="rep-head">
        <div><h2>{report.name}</h2><p className="muted">Built {new Date().toLocaleDateString()} from your account, live. Public numbers show how old they are.</p></div>
        <div className="dhero-actions rep-noprint">
          <button className="btn" onClick={csv}>Download CSV</button>
          <button className="btn btn-primary" onClick={() => window.print()}>Print or save as PDF</button>
          <button className="btn btn-quiet" onClick={onClose}>Back to reports</button>
        </div>
      </header>
      {report.widgets.map((w) => <Widget key={w} id={w} dash={dash} rivals={rivals} rank={rank} top={top} />)}
    </div>
  );
}

/** Templates, a builder, saved reports, and plain CSV downloads. */
export function MyReports() {
  const [cat, setCat] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Report | null>(null);
  const [scratch, setScratch] = useState(false);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<WidgetId[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async () => { try { setCat(await authed<Catalog>('/api/account/reports')); setError(''); } catch { setError('Could not load your reports. Try again in a moment.'); } }, []);
  useEffect(() => { void load(); }, [load]);

  const create = async (body: Record<string, unknown>) => {
    setBusy(true); setNote('');
    try { const r = await authed<Report>('/api/account/reports', { method: 'POST', body: JSON.stringify(body) }); await load(); setOpen(r); setScratch(false); setName(''); setPicked([]); }
    catch (e) { setNote(e instanceof Error ? e.message : 'Could not save the report.'); } finally { setBusy(false); }
  };
  const remove = async (r: Report) => {
    if (!confirm(`Delete the report “${r.name}”? Your data is not affected.`)) return;
    try { await authed(`/api/account/reports/${r.id}/remove`, { method: 'POST', body: '{}' }); await load(); } catch { setNote('Could not delete that report.'); }
  };
  const quick = async (kind: 'keywords' | 'channels') => {
    setNote('');
    try {
      if (kind === 'keywords') {
        const t = await authed<{ keywords: { q: string; region: string; language: string; latest: number | null; change: number | null; points: unknown[] }[] }>('/api/account/tracking?days=365');
        if (!t.keywords.length) return setNote('Nothing to export: you have no saved keywords.');
        download(`keywords-${stamp()}.csv`, ['Keyword', 'Region', 'Language', 'Latest opportunity score', 'Change in range', 'Checks'], t.keywords.map((x) => [x.q, x.region, x.language, x.latest, x.change, x.points.length]));
      } else {
        const t = await authed<{ items: Rival[] }>('/api/account/tracked');
        if (!t.items.length) return setNote('Nothing to export: you track no channels.');
        download(`channels-${stamp()}.csv`, ['Channel', 'Subscribers', 'Views 30 days', 'Typical views', 'Uploads 30 days', 'Subs gained', 'Last checked'], t.items.map((x) => [x.title, x.subs, x.views_30d, x.typical_views, x.uploads_30d, x.subs_gained, x.checked_at]));
      }
    } catch { setNote('Could not build the export. Try again.'); }
  };

  if (open) return <div className="dash"><ReportView report={open} onClose={() => setOpen(null)} /></div>;
  const full = cat ? cat.items.length >= cat.limit : false;
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>My reports</span></nav>
        <h1>My reports</h1>
        <p className="muted">Pick a template or build your own from widgets that read your real data. Export as CSV, or print and save as PDF. Reports are not emailed or scheduled: we do not send them by email.</p>
      </div>{cat && <div className="dhero-actions"><span className="muted">{cat.items.length} of {cat.limit} saved</span></div>}</header>
      {error && <p className="dempty" role="alert">{error}</p>}
      {note && <p className="dempty" role="status">{note}</p>}
      {!cat && !error && <div className="skeleton" style={{ height: 200 }} />}
      {cat && (
        <>
          <section aria-labelledby="rep-t" id="templates">
            <h2 id="rep-t">Start a report</h2>
            <div className="rep-cards">
              <button className="rep-card rep-scratch" disabled={full} onClick={() => setScratch((s) => !s)} aria-expanded={scratch}><span aria-hidden="true" className="rep-plus">+</span><strong>Start from scratch</strong><small>Choose from {cat.widgets.length} widgets to build your own report.</small></button>
              {Object.entries(cat.templates).map(([key, widgets]) => (
                <button key={key} className="rep-card" disabled={full || busy} onClick={() => create({ name: TEMPLATE_LABEL[key]?.name ?? key, template: key })}>
                  <strong>{TEMPLATE_LABEL[key]?.name ?? key}</strong><small>{TEMPLATE_LABEL[key]?.about}</small><em>{widgets.map((w) => WIDGET_LABEL[w].name).join(' · ')}</em>
                </button>
              ))}
            </div>
            {full && <p className="muted">You have used all {cat.limit} saved reports on your plan. Delete one or <Link href="/plan">upgrade</Link>.</p>}
          </section>

          {scratch && !full && (
            <form className="dcard rep-build" onSubmit={(e) => { e.preventDefault(); void create({ name: name.trim(), widgets: picked }); }}>
              <h2>Build a report</h2>
              <label>Report name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></label>
              <fieldset><legend>Widgets</legend>
                {cat.widgets.map((w) => (
                  <label key={w} className="rep-check"><input type="checkbox" checked={picked.includes(w)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, w] : p.filter((x) => x !== w)))} /><span><strong>{WIDGET_LABEL[w].name}</strong><small>{WIDGET_LABEL[w].about}</small></span></label>
                ))}
              </fieldset>
              <button className="btn btn-primary" disabled={busy || !name.trim() || picked.length === 0}>Save and open</button>
            </form>
          )}

          <section aria-labelledby="rep-s">
            <h2 id="rep-s">Saved reports</h2>
            {cat.items.length === 0 ? <p className="dempty">Nothing found. You have not saved a report yet. Pick a template above.</p> : (
              <div className="twrap"><table className="ktable"><thead><tr><th scope="col">Report</th><th scope="col">Widgets</th><th scope="col">Updated</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
                <tbody>{cat.items.map((r) => (
                  <tr key={r.id}><th scope="row">{r.name}{r.template && <small>from template</small>}</th><td>{r.widgets.map((w) => WIDGET_LABEL[w].name).join(', ')}</td><td>{new Date(r.updated_at).toLocaleDateString()}</td>
                    <td className="num"><button className="btn btn-sm" onClick={() => setOpen(r)}>Open</button> <button className="btn btn-sm btn-quiet" onClick={() => remove(r)}>Delete</button></td></tr>
                ))}</tbody></table></div>
            )}
          </section>

          <section aria-labelledby="rep-d">
            <h2 id="rep-d">Quick downloads</h2>
            <div className="rep-cards">
              <div className="dcard"><h3>Keywords</h3><p className="muted">Every saved keyword with its latest score and change over the last year.</p><button className="btn" onClick={() => quick('keywords')}>Download CSV</button></div>
              <div className="dcard"><h3>Tracked channels</h3><p className="muted">Public numbers for each channel you track.</p><button className="btn" onClick={() => quick('channels')}>Download CSV</button></div>
              <div className="dcard"><h3>Everything we hold</h3><p className="muted">Your full data export is on your account page.</p><Link className="btn" href="/account">Open account</Link></div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
