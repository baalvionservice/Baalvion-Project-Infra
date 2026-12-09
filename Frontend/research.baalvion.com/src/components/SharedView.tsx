'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { short } from '@/lib/format';
import { LineChart, MultiChart, Sparkline, type Point } from './Charts';

interface Shared {
  label: string; expires_at: string;
  keywords: { average: number | null; trend: Point[]; items: { q: string; region: string; score: number | null; previous: number | null; small_wins: number | null; history: number[] }[] };
  channels: { views: { total: number; change: number | null; series: Point[] }; subs: { total: number; change: number | null; series: Point[] }; watch_hours: number; titles: string[] } | null;
}

/** The public, read-only view behind a share link. Nothing here can change anything or identify the owner. */
export function SharedView({ token }: { token: string }) {
  const [data, setData] = useState<Shared | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    fetch(`/api/research/shared/${encodeURIComponent(token)}`, { referrerPolicy: 'no-referrer' })
      .then(async (r) => { if (!r.ok) throw new Error(); const b = await r.json(); setData(b.data ?? b); })
      .catch(() => setGone(true));
  }, [token]);

  if (gone) return (
    <div className="wrap page-top" style={{ minHeight: '60vh' }}>
      <h1>This link is not available</h1>
      <p className="muted">It may have expired or been removed by its owner. Ask them for a new one.</p>
      <Link href="/" className="btn">Go to Baalvion Research</Link>
    </div>
  );
  if (!data) return <div className="wrap page-top"><div className="skeleton" style={{ height: 240, marginTop: 40 }} /></div>;
  const c = data.channels;
  return (
    <div className="wrap page-top shared">
      <span className="kicker">Read-only snapshot</span>
      <h1>{data.label}</h1>
      <p className="muted">Shared from Baalvion Research. This link expires on {new Date(data.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
      <div className="dgrid" style={{ marginTop: 18 }}>
        <section className="dcard span2" aria-label="Opportunity score">
          <header><h2>Opportunity score over time</h2></header>
          <LineChart bridge zero={false} data={data.keywords.trend} label="Average opportunity score, last 30 days" empty="No keyword checks yet." />
        </section>
        <section className="dcard" aria-label="Average">
          <header><h2>Average opportunity</h2></header>
          <div className="bigstat"><b>{data.keywords.average ?? '—'}</b><span>across the keywords below</span></div>
        </section>
        {c && (
          <section className="dcard span3" aria-label="Channel">
            <header><h2>{c.titles.join(', ') || 'Channel'} · last 30 days</h2></header>
            <MultiChart label="Channel views and subscribers" empty="No channel data yet."
              series={[{ key: 'v', label: 'Views', color: '#5b3df5', data: c.views.series }, { key: 's', label: 'Net subscribers', color: '#0b7a54', data: c.subs.series }]} />
            <p className="note">{short(c.views.total)} views · {c.subs.total >= 0 ? '+' : ''}{c.subs.total} subscribers · {c.watch_hours.toLocaleString('en-US')} watch hours</p>
          </section>
        )}
        <section className="dcard span3" aria-label="Keywords">
          <header><h2>Keywords</h2></header>
          {data.keywords.items.length === 0 ? <p className="note">No keywords yet.</p> : (
            <div className="twrap"><table className="ktable">
              <thead><tr><th scope="col">Keyword</th><th scope="col" className="num">Opportunity</th><th scope="col">Trend</th><th scope="col" className="num">Small wins</th></tr></thead>
              <tbody>{data.keywords.items.map((k) => (
                <tr key={`${k.q}-${k.region}`}><th scope="row">{k.q}<small>{k.region}</small></th><td className="num">{k.score ?? '—'}</td><td><Sparkline values={k.history} tone={k.score != null && k.previous != null && k.score < k.previous ? 'bad' : 'good'} /></td><td className="num">{k.small_wins ?? '—'}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </section>
      </div>
      <p className="note" style={{ marginTop: 18 }}>Numbers are real YouTube data for the channels and keywords shown. <Link href="/signup">Create your own dashboard</Link></p>
    </div>
  );
}
