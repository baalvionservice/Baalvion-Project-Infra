'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { authed } from '@/lib/auth';
import { LineChart } from './Charts';
import { Fresh } from './Fresh';

const short = (n: number | null | undefined) => (n == null ? '—' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(Math.round(n)));
const ago = (at: string | null) => {
  if (!at) return 'not checked yet';
  const d = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

interface Rival { id: number; title: string; handle: string | null; subs?: number | null; views_30d?: number; uploads_30d?: number; typical_views?: number; subs_gained?: number | null; checked_at: string | null }
interface Detail extends Rival {
  content_map: { videos: number; formats: { shorts: number; long: number }; days_between_uploads: number | null; topics: { term: string; videos: number; avg_views: number }[]; best: { id: string; title: string; views: number }[] } | null;
  history: { at: string; subs: number | null; views: number }[];
  recent: { id: string; title: string; published: string; seconds: number; views: number }[];
}

/** Day-by-day change in a public counter, from our own stored daily checks (the last check of each day; a gap of several days is spread evenly). */
function dailyChange(history: Detail['history'], key: 'subs' | 'views'): { day: string; value: number | null }[] {
  const byDay = new Map<string, { t: number; v: number | null }>();
  for (const h of history) byDay.set(h.at.slice(0, 10), { t: new Date(h.at).getTime(), v: h[key] });
  const days = [...byDay.entries()].sort((a, b) => a[1].t - b[1].t);
  const out: { day: string; value: number | null }[] = [];
  for (let i = 1; i < days.length; i += 1) {
    const [day, cur] = days[i]; const prev = days[i - 1][1];
    const gap = Math.max(1, Math.round((new Date(day).getTime() - new Date(days[i - 1][0]).getTime()) / 86_400_000));
    out.push({ day, value: cur.v == null || prev.v == null ? null : Math.round((cur.v - prev.v) / gap) });
  }
  return out;
}

type Finding = { tone: 'good' | 'warn' | 'info'; text: string };
/** Plain rules over public numbers. Each one says what it saw; none predicts results. */
function audit(d: Detail): Finding[] {
  const out: Finding[] = [];
  const cm = d.content_map;
  if (cm?.days_between_uploads != null) {
    const g = cm.days_between_uploads;
    out.push(g <= 7 ? { tone: 'good', text: `Posts about every ${g} day${g === 1 ? '' : 's'} on average.` } : g > 30 ? { tone: 'warn', text: `Long gaps: about ${g} days between recent uploads.` } : { tone: 'info', text: `Posts about every ${g} days on average.` });
  }
  if (d.subs && d.typical_views != null) {
    const r = (d.typical_views / d.subs) * 100;
    out.push(r < 1 ? { tone: 'warn', text: `A typical video reaches ${r.toFixed(1)}% of subscribers, which is low.` } : { tone: r >= 10 ? 'good' : 'info', text: `A typical video reaches ${r.toFixed(1)}% of subscribers.` });
  }
  if (cm && cm.videos > 0) out.push({ tone: 'info', text: `Format mix in the last ${cm.videos} videos: ${cm.formats.shorts} Shorts, ${cm.formats.long} long.` });
  if (d.typical_views && cm?.best[0] && cm.best[0].views > d.typical_views * 5) out.push({ tone: 'info', text: `One video (“${cm.best[0].title.slice(0, 60)}”) has over 5× the typical views, so averages lean on a hit.` });
  const lens = d.recent.map((v) => v.title.length);
  if (lens.length >= 3) {
    const avg = Math.round(lens.reduce((a, b) => a + b, 0) / lens.length);
    out.push(avg > 70 ? { tone: 'warn', text: `Titles average ${avg} characters; long titles get cut off in search.` } : { tone: 'info', text: `Titles average ${avg} characters.` });
  }
  return out;
}

/** Compare tracked channels side by side, then open one for growth, rule-based audit and top videos. */
export function CompareChannels() {
  const [list, setList] = useState<Rival[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { authed<{ items: Rival[] }>('/api/account/tracked').then((r) => setList(r.items), () => setError('Could not load your tracked channels.')); }, []);
  const rows = useMemo(() => [...(list ?? [])].sort((a, b) => (b.views_30d ?? 0) - (a.views_30d ?? 0)), [list]);
  const max = (k: 'subs' | 'views_30d' | 'typical_views') => Math.max(1, ...rows.map((r) => Number(r[k] ?? 0)));
  const openOne = async (id: number) => { setBusy(true); try { setOpen(await authed<Detail>(`/api/account/tracked/${id}`)); } catch { setError('Could not open that channel.'); } finally { setBusy(false); } };
  const bar = (v: number | null | undefined, m: number) => <span className="cmpbar" aria-hidden="true"><i style={{ width: `${Math.round((Number(v ?? 0) / m) * 100)}%` }} /></span>;
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Compare channels</span></nav>
        <h1>Compare channels</h1>
        <p className="muted">Public numbers for channels you track: subscribers, views in 30 days, typical views and uploads. Earnings are never shown.</p>
      </div><div className="dhero-actions"><Link href="/account" className="btn">Track a channel</Link></div></header>
      {error && <p className="dempty" role="alert">{error}</p>}
      {!list && !error && <div className="skeleton" style={{ height: 200 }} />}
      {list && rows.length === 0 && <div className="dempty"><p>Track a few channels in your niche to compare them.</p><Link href="/account" className="btn btn-primary">Track a channel</Link></div>}
      {rows.length > 0 && (
        <div className="twrap"><table className="ktable">
          <thead><tr><th scope="col">Channel</th><th scope="col" className="num">Subscribers</th><th scope="col" className="num">Views, 30 days</th><th scope="col" className="num">Typical views</th><th scope="col" className="num">Uploads, 30 days</th><th scope="col" className="num">Subs gained</th><th scope="col"><span className="sr">Open</span></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.title}<small>{r.handle ?? ''}</small><Fresh at={r.checked_at} label="Public numbers from" /></th>
              <td className="num">{short(r.subs)}{bar(r.subs, max('subs'))}</td>
              <td className="num">{short(r.views_30d)}{bar(r.views_30d, max('views_30d'))}</td>
              <td className="num">{short(r.typical_views)}{bar(r.typical_views, max('typical_views'))}</td>
              <td className="num">{r.uploads_30d ?? '—'}</td>
              <td className="num">{r.subs_gained == null ? '—' : r.subs_gained}</td>
              <td className="num"><button className="btn btn-sm" disabled={busy} onClick={() => openOne(r.id)}>Open</button></td>
            </tr>))}</tbody>
        </table></div>
      )}
      {open && (
        <section className="dcard" aria-label={`${open.title} overview`}>
          <h2>{open.title} <button className="btn btn-sm btn-quiet" onClick={() => setOpen(null)}>Close</button></h2>
          <LineChart data={open.history.map((h) => ({ day: h.at.slice(0, 10), value: h.subs }))} label={`Subscribers of ${open.title}`} empty="Needs two daily checks to draw growth." />
          <h3>Daily change</h3>
          <p className="muted">The change in YouTube’s public view and subscriber counters between our own daily checks of this channel. These are public counters, not traffic analytics: they do not show where viewers came from or how long they watched.</p>
          <LineChart data={dailyChange(open.history, 'views')} label={`Views added per day for ${open.title}`} empty="Needs two daily checks on different days to show change." />
          <LineChart data={dailyChange(open.history, 'subs')} label={`Subscribers gained per day for ${open.title}`} empty="Needs two daily checks on different days to show change." />
          <p><Fresh at={open.checked_at} label="Last check:" /></p>
          <h3>Audit</h3>
          <p className="muted">Rule-based reading of public numbers. It describes what the channel does; it does not predict results.</p>
          <ul>{audit(open).map((f, i) => <li key={i}><strong>{f.tone === 'good' ? 'Good: ' : f.tone === 'warn' ? 'Watch: ' : ''}</strong>{f.text}</li>)}</ul>
          {open.content_map && open.content_map.topics.length > 0 && <><h3>Topics in recent videos</h3><p>{open.content_map.topics.slice(0, 10).map((t) => `${t.term} (${t.videos})`).join(' · ')}</p></>}
          <h3>Recent videos</h3>
          <div className="twrap"><table className="ktable"><thead><tr><th scope="col">Title</th><th scope="col" className="num">Views</th><th scope="col" className="num">Posted</th></tr></thead>
            <tbody>{[...open.recent].sort((a, b) => b.views - a.views).map((v) => <tr key={v.id}><th scope="row"><a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a></th><td className="num">{short(v.views)}</td><td className="num">{ago(v.published)}</td></tr>)}</tbody></table></div>
        </section>
      )}
    </div>
  );
}

/** Checks a draft title, description and tags against plain publishing rules. Runs in the browser; nothing is sent anywhere. */
export function VideoSeoCheck() {
  const [kw, setKw] = useState(''); const [title, setTitle] = useState(''); const [desc, setDesc] = useState(''); const [tags, setTags] = useState('');
  const k = kw.trim().toLowerCase();
  const tagList = tags.split(',').map((t) => t.trim()).filter(Boolean);
  const hashtags = (desc.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
  const checks: { ok: boolean; text: string }[] = [
    { ok: title.length > 0 && title.length <= 60, text: `Title is ${title.length} characters. Up to about 60 shows fully in search.` },
    ...(k ? [
      { ok: title.toLowerCase().includes(k), text: 'Your keyword appears in the title.' },
      { ok: title.toLowerCase().indexOf(k) >= 0 && title.toLowerCase().indexOf(k) <= 30, text: 'Your keyword is near the start of the title.' },
      { ok: desc.toLowerCase().slice(0, 150).includes(k), text: 'Your keyword appears in the first 150 characters of the description.' },
      { ok: tagList.some((t) => t.toLowerCase().includes(k)), text: 'At least one tag contains your keyword.' },
    ] : []),
    { ok: desc.length >= 200, text: `Description is ${desc.length} characters. 200 or more gives viewers and YouTube context.` },
    { ok: tagList.length >= 3 && tagList.length <= 15, text: `${tagList.length} tags. A handful (3–15) is enough; tags matter little.` },
    { ok: hashtags <= 3, text: `${hashtags} hashtag${hashtags === 1 ? '' : 's'} in the description. Three or fewer is the usual advice; YouTube ignores all if you use over 15.` },
  ];
  const pass = checks.filter((c) => c.ok).length;
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Video SEO check</span></nav>
        <h1>Video SEO check</h1>
        <p className="muted">Paste a draft before you publish. These are common publishing rules, not a ranking score; nothing is sent to our servers.</p>
      </div></header>
      <div className="bv-split">
        <div className="dcard bv-form">
          <h2>Your draft</h2>
          <label>Target keyword<input value={kw} onChange={(e) => setKw(e.target.value)} maxLength={80} placeholder="e.g. london street food" /></label>
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="The title you plan to publish" /></label>
          <label>Description<textarea rows={8} value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={5000} placeholder="What the video covers, in your viewers’ words" /></label>
          <label>Tags, comma separated<input value={tags} onChange={(e) => setTags(e.target.value)} maxLength={500} placeholder="street food, london, travel" /></label>
        </div>
        <section className="dcard" aria-live="polite">
          <header><h2>{pass} of {checks.length} checks passed</h2></header>
          <div className="bv-meter" aria-hidden="true"><i style={{ width: `${Math.round((pass / checks.length) * 100)}%` }} /></div>
          <ul className="ex-checks">{checks.map((c, i) => <li key={i} className={c.ok ? 'ex-pass' : 'ex-wait'}><i aria-hidden="true">{c.ok ? '✓' : '!'}</i><span><span className="sr-only">{c.ok ? 'Pass: ' : 'Fix: '}</span>{c.text}</span></li>)}</ul>
          <p className="muted">Want a keyword to aim for? <Link href="/explore">Open the keyword explorer</Link>.</p>
        </section>
      </div>
    </div>
  );
}

const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
function download(name: string, header: string[], rows: unknown[][]) {
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}

/** Download your keywords and tracked channels as CSV, or print the page. */
export function Reports() {
  const [msg, setMsg] = useState('');
  const run = async (kind: 'keywords' | 'channels') => {
    setMsg('');
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      if (kind === 'keywords') {
        const t = await authed<{ keywords: { q: string; region: string; language: string; latest: number | null; change: number | null; points: unknown[] }[] }>('/api/account/tracking?days=365');
        if (!t.keywords.length) return setMsg('Nothing to export: you have no saved keywords.');
        download(`keywords-${stamp}.csv`, ['Keyword', 'Region', 'Language', 'Latest opportunity score', 'Change in range', 'Checks'], t.keywords.map((x) => [x.q, x.region, x.language, x.latest, x.change, x.points.length]));
      } else {
        const t = await authed<{ items: Rival[] }>('/api/account/tracked');
        if (!t.items.length) return setMsg('Nothing to export: you track no channels.');
        download(`channels-${stamp}.csv`, ['Channel', 'Handle', 'Subscribers', 'Views 30 days', 'Typical views', 'Uploads 30 days', 'Subs gained', 'Last checked'], t.items.map((x) => [x.title, x.handle, x.subs, x.views_30d, x.typical_views, x.uploads_30d, x.subs_gained, x.checked_at]));
      }
    } catch { setMsg('Could not build the export. Try again.'); }
  };
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Reports</span></nav>
        <h1>Reports</h1>
        <p className="muted">Take your data with you. Files include only what you see in the app. For everything we hold about you, use Download my data on your account page.</p>
      </div></header>
      <div className="dcard"><h2>Keywords</h2><p className="muted">Every saved keyword with its latest opportunity score and change over the last year.</p><button className="btn btn-primary" onClick={() => run('keywords')}>Download CSV</button></div>
      <div className="dcard"><h2>Tracked channels</h2><p className="muted">Public numbers for each channel you track.</p><button className="btn btn-primary" onClick={() => run('channels')}>Download CSV</button></div>
      <div className="dcard"><h2>Print or save as PDF</h2><p className="muted">Use your browser’s print dialog on any page, for example <Link href="/dashboard">the dashboard</Link>.</p><button className="btn" onClick={() => window.print()}>Print this page</button></div>
      {msg && <p className="dempty" role="status">{msg}</p>}
    </div>
  );
}
