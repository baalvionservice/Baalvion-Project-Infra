'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { COUNTRIES, languageFor } from '@/lib/countries';
import { short } from '@/lib/format';

interface Item { id: string; title: string; channel: string; subs: number; views: number; times_channel_size: number; keyword: string }
interface Feed { region: string; days: number; items: Item[]; note: string }

export function Outliers() {
  const [region, setRegion] = useState('US');
  const [feed, setFeed] = useState<Feed | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setFeed(null); setError('');
    fetch(`/api/research/outliers?${new URLSearchParams({ region })}`)
      .then((r) => r.json())
      .then((b) => (b.success ? setFeed(b.data) : setError(b.error?.message ?? 'Could not load the feed.')), () => setError('Could not load the feed.'));
  }, [region]);

  return (
    <>
      <div className="toolbar">
        <select className="input" aria-label="Country" value={region} onChange={(e) => setRegion(e.target.value)} style={{ maxWidth: 260 }}>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </div>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>}
      {!feed && !error && <div className="skeleton" style={{ height: 200, marginTop: 24 }} />}
      {feed && feed.items.length === 0 && <p className="card" style={{ marginTop: 24 }}>No outliers found in this country yet. This feed fills as people search keywords; try the <Link href="/explore">explorer</Link>.</p>}
      {feed && feed.items.length > 0 && (
        <>
          <div className="table-wrap" style={{ marginTop: 24 }}>
            <table>
              <thead><tr><th>Video</th><th>Channel</th><th className="num">Subscribers</th><th className="num">Views</th><th className="num">Views vs channel size</th><th>Found for</th></tr></thead>
              <tbody>
                {feed.items.map((v) => (
                  <tr key={v.id}>
                    <td><a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a></td>
                    <td>{v.channel}</td>
                    <td className="num">{short(v.subs)}</td>
                    <td className="num">{short(v.views)}</td>
                    <td className="num"><span className="pill good">{v.times_channel_size}×</span></td>
                    <td><Link href={`/explore?${new URLSearchParams({ q: v.keyword, country: region, lang: languageFor(region) })}`}>{v.keyword}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note" style={{ marginTop: 16 }}>{feed.note}</p>
        </>
      )}
    </>
  );
}
