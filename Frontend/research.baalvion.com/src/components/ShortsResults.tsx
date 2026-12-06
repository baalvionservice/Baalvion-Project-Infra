'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiProblem, exploreShorts, type ShortsExploration } from '@/lib/api';
import { countryByCode } from '@/lib/countries';
import { ageText, plural, short } from '@/lib/format';
import { Expansion } from './Expansion';
import { Heatmap } from './Heatmap';
import { Trend } from './Trend';
import { Icon } from './Icon';
import { SaveButton } from './Account';

const OPENING = { good: ['Good opening for Shorts', 'good'], possible: ['Possible opening for Shorts', 'warn'], hard: ['Hard to break into', 'bad'], thin: ['Not enough Shorts to judge', ''] } as const;
const checkedAt = (iso: string) => `${new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`;

function View({ r }: { r: ShortsExploration }) {
  const [label, tone] = OPENING[r.reading.opening];
  const country = countryByCode(r.region)?.name ?? r.region;
  const read = r.reading;
  return (
    <article>
      <div className="result-head">
        <div style={{ flex: 1, minWidth: 260 }}>
          <h1 className="result-title">{r.q}</h1>
          <p style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span className={`pill ${tone}`}>{label}</span>
            <span className="pill">{country}</span>
            <span className="pill">Shorts only</span>
            <span className="note">{r.cached ? `Saved result from ${ageText(r.age_minutes)}` : 'Checked just now'}</span>
          </p>
        </div>
        <span style={{ display: 'inline-flex', gap: 10, flexWrap: 'wrap' }}><SaveButton q={r.q} region={r.region} language={r.language} /></span>
      </div>
      <p className="note" style={{ marginTop: 14 }}>{read.note}</p>

      <div className="tiles">
        <div className="tile"><small>Shorts found</small><b>{read.sample}</b></div>
        <div className="tile"><small>Small-channel wins</small><b>{read.small_wins}</b></div>
        <div className="tile"><small>Typical views</small><b>{short(read.median_views)}</b></div>
        <div className="tile"><small>Typical views an hour</small><b>{short(read.median_views_per_hour)}</b></div>
        <div className="tile"><small>Typical length</small><b>{read.median_seconds ? `${read.median_seconds} sec` : '—'}</b></div>
        <div className="tile"><small>Posted last 30 days</small><b>{read.fresh_share}%</b></div>
        <div className="tile"><small>From channels over 1M</small><b>{read.big_channel_share}%</b></div>
      </div>
      <p className="note" style={{ marginTop: 10 }}>Shorts are judged on their own: there is no Opportunity Score here, because that score is built for long videos. Search demand is not measured.</p>
      <p style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Link className="btn" href={`/ai?${new URLSearchParams({ q: r.q, country: r.region, mode: 'shorts' })}#ideas`}>Get 20 Shorts ideas for this keyword</Link>
        <Link className="btn" href={`/long-form?${new URLSearchParams({ q: r.q, country: r.region, lang: r.language })}`}>See the long-form side</Link>
      </p>

      <Trend keywords={[r.q]} region={r.region} language={r.language} />

      {r.expansion.items.length > 0 && <Expansion data={r.expansion} region={r.region} language={r.language} to="/shorts" />}

      <h2 className="h4">The Shorts YouTube showed, in its order</h2>
      {r.ranking.length === 0 ? <p className="note">YouTube returned no Shorts for this keyword in this country.</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Short</th><th>Channel</th><th className="num">Subscribers</th><th className="num">Views</th><th className="num">Views vs channel size</th><th className="num">Views an hour</th><th className="num">Seconds</th></tr></thead>
            <tbody>
              {r.ranking.map((v) => (
                <tr key={v.id}>
                  <td>{v.rank}</td>
                  <td><a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a></td>
                  <td>{v.channel}</td>
                  <td className="num">{v.subs === null ? 'hidden' : short(v.subs)}</td>
                  <td className="num">{short(v.views)}</td>
                  <td className="num">{v.times_channel_size === null ? '—' : `${v.times_channel_size}×`}</td>
                  <td className="num">{v.views_per_hour === undefined ? '—' : short(v.views_per_hour)}</td>
                  <td className="num">{v.seconds}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {r.tags.length > 0 && (
        <>
          <h2 className="h4">Tags these Shorts repeat</h2>
          <div className="chips">{r.tags.slice(0, 15).map((t) => <span key={t.tag} className="chip">{t.tag}<small>{plural(t.videos, 'Short')}</small></span>)}</div>
        </>
      )}

      <h2 className="h4">When winning Shorts were posted</h2>
      <Heatmap data={r.heatmap} start="shorts" />

      <p className="note" style={{ marginTop: 36, paddingTop: 20, borderTop: '1px solid var(--line)' }}>{r.note} Data from the YouTube API, checked {checkedAt(r.taken_at)}.</p>
    </article>
  );
}

export function ShortsResults({ q, region, language }: { q: string; region: string; language: string }) {
  const [state, setState] = useState<{ status: 'loading' } | { status: 'ok'; data: ShortsExploration } | { status: 'error'; error: Error }>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    exploreShorts(q, region, language, controller.signal).then(
      (data) => setState({ status: 'ok', data }),
      (error: Error) => { if (error.name !== 'AbortError') setState({ status: 'error', error }); },
    );
    return () => controller.abort();
  }, [q, region, language, attempt]);

  if (state.status === 'loading') return (
    <div aria-live="polite" aria-busy="true">
      <p className="sr-only">Looking up Shorts on YouTube. This can take a few seconds.</p>
      <div className="skeleton" style={{ height: 96, width: 380, maxWidth: '100%' }} />
      <div className="tiles">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton" style={{ height: 78 }} />)}</div>
    </div>
  );
  if (state.status === 'error') {
    const busy = state.error instanceof ApiProblem && (state.error.code === 'BUSY' || state.error.status === 429 || state.error.status === 503);
    return (
      <div className={`alert ${busy ? 'warn' : 'bad'}`} role="alert">
        <Icon name="alert" />
        <div><b>{busy ? 'Please try again in a little while' : 'We could not get that result'}</b><p>{state.error.message}</p><button className="btn" style={{ marginTop: 14, color: 'var(--ink)' }} onClick={() => setAttempt((n) => n + 1)}>Try again</button></div>
      </div>
    );
  }
  return <View r={state.data} />;
}
