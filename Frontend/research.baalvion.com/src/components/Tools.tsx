'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { LineChart, Sparkline } from './Charts';
import { Fresh } from './Fresh';

function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    setData(null); setError(false);
    authed<T>(path).then((d) => { if (live) setData(d); }, () => { if (live) setError(true); });
    return () => { live = false; };
  }, [path]);
  return { data, error };
}

const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n));

interface TrackKw { id: number; q: string; region: string; language: string; points: { day: string; score: number }[]; latest: number | null; change: number | null }
interface Tracking { days: number; retention_days?: number; keywords: TrackKw[]; regions: string[] }

/** Keyword tracking: how each saved keyword's opportunity score moved between checks. Not search rank, and not search volume. */
export function KeywordTracking() {
  const [days, setDays] = useState(90);
  const [region, setRegion] = useState('');
  const { data, error } = useLoad<Tracking>(`/api/account/tracking?days=${days}${region ? `&region=${region}` : ''}`);
  const [pick, setPick] = useState<number | null>(null);
  const items = data?.keywords ?? [];
  const sel = items.find((k) => k.id === pick) ?? items.find((k) => k.points.length > 1) ?? items[0];
  return (
    <div className="dash">
      <header className="dhero">
        <div>
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Keyword tracking</span></nav>
          <h1>Keyword tracking</h1>
          <p className="muted">Opportunity score of each saved keyword, one point per day it was checked. This is how open the topic is to small channels. It is not your rank on YouTube search and not search volume, which YouTube does not publish.</p>
        </div>
        <div className="dhero-actions">
          {data && data.regions.length > 1 && (
            <select aria-label="Region" value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="">All regions</option>{data.regions.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          )}
          <div className="seg" role="group" aria-label="Date range">
            {[30, 90, 180, 365].filter((r) => r <= Math.max(30, data?.retention_days ?? 365)).map((r) => <button key={r} aria-pressed={days === r} onClick={() => setDays(r)}>{r} days</button>)}
          </div>
        </div>
      </header>
      {data?.retention_days != null && data.retention_days < 365 && <p className="muted">We keep these scores for {data.retention_days} days, because YouTube’s developer rules limit how long data from YouTube can be stored. Download a CSV from Reports if you want to keep your own copy.</p>}
      {error && <p className="dempty" role="alert">Could not load your keywords. Try again in a moment.</p>}
      {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
      {data && items.length === 0 && (
        <div className="dempty"><p>Nothing found. You have no saved keywords{region ? ` in ${region}` : ''} yet.</p><Link href="/explore" className="btn btn-primary">Open keyword explorer</Link></div>
      )}
      {sel && (
        <section className="dcard">
          <h2>{sel.q} <small className="muted">{sel.region} · {sel.language}</small></h2>
          <LineChart data={sel.points.map((p) => ({ day: p.day, value: p.score }))} label={`Opportunity score for ${sel.q}`} empty="Checked once so far. A line appears after a second check on another day." zero={false} />
        </section>
      )}
      {items.length > 0 && (
        <div className="twrap">
          <table className="ktable">
            <thead><tr><th scope="col">Keyword</th><th scope="col" className="num">Latest score</th><th scope="col" className="num">Change</th><th scope="col">Trend</th><th scope="col" className="num">Checks</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {items.map((k) => (
                <tr key={k.id}>
                  <th scope="row"><button className="linklike" onClick={() => setPick(k.id)}>{k.q}</button><small>{k.region} · {k.language}</small></th>
                  <td className="num">{k.latest ?? '—'}</td>
                  <td className="num">{k.change == null ? '—' : `${k.change > 0 ? '+' : ''}${k.change}`}</td>
                  <td><Sparkline values={k.points.map((p) => p.score)} tone={k.change != null && k.change < 0 ? 'bad' : 'good'} /></td>
                  <td className="num">{k.points.length}</td>
                  <td className="num"><Link className="btn btn-sm" href={`/explore?${new URLSearchParams({ q: k.q, country: k.region })}`}>Re-check</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface Gap { channels: number; videos: number; saved: number; as_of: string | null; items: { term: string; videos: number; channels: number; avg_views: number }[] }

/** Topic gap: tags that tracked competitors use on their recent videos and you have not saved. */
export function TopicGap() {
  const { data, error } = useLoad<Gap>('/api/account/gap');
  return (
    <div className="dash">
      <header className="dhero">
        <div>
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>Topic gap</span></nav>
          <h1>Topic gap</h1>
          <p className="muted">Tags used on the recent videos of channels you track that are not among your saved keywords. Based only on public tags from the latest snapshot; creators can leave tags empty, so this is a sample, not their full strategy.</p>
        </div>
      </header>
      {error && <p className="dempty" role="alert">Could not load the topic gap. Try again in a moment.</p>}
      {!data && !error && <div className="skeleton" style={{ height: 220 }} />}
      {data && data.channels === 0 && (
        <div className="dempty"><p>Nothing found. Track at least one competitor channel to compare topics.</p><Link href="/account" className="btn btn-primary">Track a channel</Link></div>
      )}
      {data && data.channels > 0 && data.items.length === 0 && <div className="dempty"><p>Nothing found. {data.videos} recent videos from {data.channels} channel{data.channels === 1 ? '' : 's'} used no tags you have not already covered.</p></div>}
      {data && data.items.length > 0 && (
        <>
          <p className="muted">From {data.videos} recent videos on {data.channels} tracked channel{data.channels === 1 ? '' : 's'}; you have {data.saved} saved keyword{data.saved === 1 ? '' : 's'}. <Fresh at={data.as_of} label="Oldest channel data:" /></p>
          <div className="twrap">
            <table className="ktable">
              <thead><tr><th scope="col">Topic tag</th><th scope="col" className="num">Channels</th><th scope="col" className="num">Videos</th><th scope="col" className="num">Avg views</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
              <tbody>
                {data.items.map((i) => (
                  <tr key={i.term}>
                    <th scope="row">{i.term}</th>
                    <td className="num">{i.channels}</td><td className="num">{i.videos}</td><td className="num">{short(i.avg_views)}</td>
                    <td className="num"><Link className="btn btn-sm" href={`/explore?${new URLSearchParams({ q: i.term })}`}>Check it</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
