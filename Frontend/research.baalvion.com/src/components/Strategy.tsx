'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { authed } from '@/lib/auth';
import { short } from '@/lib/format';
import { Fresh } from './Fresh';

function useLoad<T>(path: string) {
  const [s, set] = useState<{ data: T | null; error: boolean; path: string }>({ data: null, error: false, path });
  useEffect(() => {
    let live = true;
    authed<T>(path).then((d) => live && set({ data: d, error: false, path }), () => live && set({ data: null, error: true, path }));
    return () => { live = false; };
  }, [path]);
  return s.path === path ? { data: s.data, error: s.error } : { data: null, error: false };
}

const STOP = new Set(['the', 'and', 'for', 'how', 'with', 'you', 'your', 'from', 'that', 'this', 'what', 'why', 'best', 'new', 'vlog', 'video', 'videos', 'tips', 'tip', 'in', 'of', 'to', 'a', 'an', 'on', 'is', 'my']);
const words = (t: string) => [...new Set(t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !STOP.has(w)))];

interface Kw { id: number; q: string; region: string; latest: number | null }
interface Gap { items: { term: string; videos: number; channels: number }[]; channels: number }
interface Member { text: string; kind: 'saved' | 'gap'; score?: number | null; region?: string; channels?: number }
interface Cluster { name: string; members: Member[] }

/** Groups by the most common shared word. A rule, not a model: a term goes to the shared word that appears in the most terms, or to "Other". */
export function cluster(all: Member[]): Cluster[] {
  const freq = new Map<string, number>();
  for (const m of all) for (const w of words(m.text)) freq.set(w, (freq.get(w) ?? 0) + 1);
  const groups = new Map<string, Member[]>(); const other: Member[] = [];
  for (const m of all) {
    const best = words(m.text).filter((w) => (freq.get(w) ?? 0) >= 2).sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0) || a.localeCompare(b))[0];
    if (best) groups.set(best, [...(groups.get(best) ?? []), m]); else other.push(m);
  }
  const out: Cluster[] = [...groups.entries()].map(([name, members]) => ({ name, members })).sort((a, b) => b.members.length - a.members.length || a.name.localeCompare(b.name));
  if (other.length) out.push({ name: 'Other', members: other });
  return out;
}

const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };

/** Topic clusters from your saved keywords and the tags tracked competitors use that you have not saved. */
export function StrategyBuilder() {
  const kws = useLoad<{ keywords: Kw[] }>('/api/account/tracking?days=365');
  const gap = useLoad<Gap>('/api/account/gap');
  const clusters = useMemo(() => {
    if (!kws.data || !gap.data) return null;
    const m: Member[] = [
      ...kws.data.keywords.map((k): Member => ({ text: k.q, kind: 'saved', score: k.latest, region: k.region })),
      ...gap.data.items.map((g): Member => ({ text: g.term, kind: 'gap', channels: g.channels })),
    ];
    return cluster(m);
  }, [kws.data, gap.data]);
  const failed = kws.error || gap.error;
  const exportCsv = () => {
    if (!clusters) return;
    const rows = clusters.flatMap((c) => c.members.map((m) => [c.name, m.text, m.kind === 'saved' ? 'your saved keyword' : 'competitor tag not yet saved', m.score ?? '', m.channels ?? '']));
    const csv = [['Topic', 'Term', 'Source', 'Opportunity score', 'Tracked channels using it'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `strategy-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Strategy builder</span></nav>
        <h1>Strategy builder</h1>
        <p className="muted">Your saved keywords and the tags competitors use, grouped into topics by shared words. It is a simple word-matching rule, not a prediction. Use the clusters to see where you have depth and where you have none.</p>
      </div><div className="dhero-actions">{clusters && clusters.length > 0 && <button className="btn" onClick={exportCsv}>Download CSV</button>}</div></header>
      {failed && <p className="dempty" role="alert">Could not load your keywords. Try again in a moment.</p>}
      {!clusters && !failed && <div className="skeleton" style={{ height: 220 }} />}
      {clusters && clusters.length === 0 && <div className="dempty"><p>Nothing found. Save some keywords and track a few competitor channels to build topics.</p><Link href="/explore" className="btn btn-primary">Open keyword explorer</Link></div>}
      {clusters && clusters.length > 0 && (
        <div className="rep-cards">
          {clusters.map((c) => {
            const mine = c.members.filter((m) => m.kind === 'saved'); const theirs = c.members.filter((m) => m.kind === 'gap');
            const scored = mine.filter((m) => m.score != null);
            const avg = scored.length ? Math.round(scored.reduce((n, m) => n + (m.score ?? 0), 0) / scored.length) : null;
            return (
              <section key={c.name} className="dcard">
                <h2>{c.name}</h2>
                <p className="muted">{mine.length} saved · {theirs.length} from competitors · average score {avg ?? '—'}{mine.length === 0 && theirs.length > 0 ? ' · you have nothing saved here yet' : ''}</p>
                {mine.length > 0 && <><h3>Your keywords</h3><ul>{mine.map((m) => <li key={`s-${m.text}-${m.region}`}><Link href={`/explore?${new URLSearchParams({ q: m.text, ...(m.region ? { country: m.region } : {}) })}`}>{m.text}</Link> <small className="muted">score {m.score ?? '—'}</small></li>)}</ul></>}
                {theirs.length > 0 && <><h3>Competitors use</h3><ul>{theirs.map((m) => <li key={`g-${m.text}`}><Link href={`/explore?${new URLSearchParams({ q: m.text })}`}>{m.text}</Link> <small className="muted">{m.channels} channel{m.channels === 1 ? '' : 's'}</small></li>)}</ul></>}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface TopVid { id: string; title: string; channel: string; published: string; seconds: number | null; views: number; views_per_day: number; checked_at: string }

/** Best recent videos across the channels you track, from their latest stored public numbers. */
export function TopVideos() {
  const [days, setDays] = useState(90);
  const { data, error } = useLoad<{ channels: number; days: number; items: TopVid[] }>(`/api/account/top-videos?days=${days}`);
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Top videos</span></nav>
        <h1>Top videos</h1>
        <p className="muted">The most-viewed recent videos from channels you track. These are public view counts at the last check, so older videos have had longer to collect views; “per day” evens that out.</p>
      </div><div className="dhero-actions"><div className="seg" role="group" aria-label="Published within">{[30, 90, 365].map((r) => <button key={r} aria-pressed={days === r} onClick={() => setDays(r)}>{r} days</button>)}</div></div></header>
      {error && <p className="dempty" role="alert">Could not load top videos. Try again in a moment.</p>}
      {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
      {data && data.channels === 0 && <div className="dempty"><p>Nothing found. Track a few channels to see their best videos.</p><Link href="/account" className="btn btn-primary">Track a channel</Link></div>}
      {data && data.channels > 0 && data.items.length === 0 && <div className="dempty"><p>Nothing found. None of the {data.channels} tracked channel{data.channels === 1 ? '' : 's'} has a stored video from the last {days} days.</p></div>}
      {data && data.items.length > 0 && (
        <div className="twrap"><table className="ktable">
          <thead><tr><th scope="col">Video</th><th scope="col">Channel</th><th scope="col" className="num">Views</th><th scope="col" className="num">Per day</th><th scope="col" className="num">Published</th><th scope="col">Updated</th></tr></thead>
          <tbody>{data.items.map((v) => (
            <tr key={v.id}>
              <th scope="row"><a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a></th>
              <td>{v.channel}</td><td className="num">{short(v.views)}</td><td className="num">{short(v.views_per_day)}</td>
              <td className="num">{new Date(v.published).toLocaleDateString()}</td><td><Fresh at={v.checked_at} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}
