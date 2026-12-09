'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiProblem, explore, type Exploration } from '@/lib/api';
import { countryByCode } from '@/lib/countries';
import { ageText, hourText, plural, short } from '@/lib/format';
import { Expansion } from './Expansion';
import { Heatmap } from './Heatmap';
import { Icon } from './Icon';

export type Focus = 'publishing' | 'niches' | 'hidden';

const TITLE: Record<Focus, string> = { publishing: 'Best time to publish', niches: 'Micro-niches', hidden: 'Hidden opportunities' };
const SMALL = 100_000;

function Publishing({ r }: { r: Exploration }) {
  return (
    <>
      <p className="note" style={{ marginTop: 14 }}>When the videos that beat their own channel&rsquo;s size were posted for this keyword. It describes past uploads and does not predict when a new video will do well.</p>
      {r.times.enough ? (
        <div className="grid g2" style={{ marginTop: 14 }}>
          <div className="card" style={{ padding: 22 }}><small className="note">Most common days</small><p style={{ color: 'var(--ink)', fontSize: 20, fontWeight: 650, marginTop: 6 }}>{r.times.days?.map((d) => d.day).join(' · ')}</p></div>
          <div className="card" style={{ padding: 22 }}><small className="note">Most common hours</small><p style={{ color: 'var(--ink)', fontSize: 20, fontWeight: 650, marginTop: 6 }}>{r.times.hours?.map((h) => hourText(h.hour)).join(' · ')}</p></div>
        </div>
      ) : <p className="note" style={{ marginTop: 14 }}>{r.times.note} ({plural(r.times.sample, 'winning video')} found.)</p>}
      {r.times.enough && <p className="note" style={{ marginTop: 10 }}>From {r.times.sample} winning videos. {r.times.note}</p>}
      {r.heatmap ? <Heatmap data={r.heatmap} /> : <p className="note" style={{ marginTop: 14 }}>This saved result is older than the weekly heatmap. Search the keyword again after it expires to see it.</p>}
    </>
  );
}

function Niches({ r }: { r: Exploration }) {
  const open = r.expansion ? { ...r.expansion, items: r.expansion.items.filter((i) => i.opening === 'open' || i.opening === 'mixed') } : null;
  return (
    <>
      <p className="note" style={{ marginTop: 14 }}>Narrower topics read from the titles and tags of the videos that rank for this keyword, kept to the ones where small channels are already winning. This shows how the winners word the topic; it is not search volume.</p>
      {open && open.items.length > 0
        ? <Expansion data={open} region={r.region} language={r.language} to="/micro-niches" />
        : <p className="note" style={{ marginTop: 14 }}>{r.expansion ? 'No narrower topic with room for small channels was found in these results. A broader keyword usually shows more.' : 'This saved result is older than keyword expansion. Search the keyword again after it expires.'}</p>}
    </>
  );
}

function Hidden({ r }: { r: Exploration }) {
  const wins = r.ranking.filter((v) => v.subs !== null && v.subs < SMALL && v.times_channel_size !== null && v.times_channel_size >= 3);
  const niches = (r.expansion?.items ?? []).filter((i) => i.opening === 'open').length;
  return (
    <>
      <p className="note" style={{ marginTop: 14 }}>Videos from small channels that got at least 3 times their channel&rsquo;s subscriber count in views, plus narrower topics where small channels already win. A sign the topic, not the channel, pulled the audience.</p>
      <div className="tiles">
        <div className="tile"><small>Small-channel outperformers</small><b>{wins.length}</b></div>
        <div className="tile"><small>Open narrower topics</small><b>{niches}</b></div>
        <div className="tile"><small>Small-channel wins overall</small><b>{r.small_wins}</b></div>
      </div>
      {wins.length === 0 ? <p className="note">No video in the top results beat its channel&rsquo;s size by 3 times or more.</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Video</th><th>Channel</th><th className="num">Subscribers</th><th className="num">Views</th><th className="num">Views vs channel size</th></tr></thead>
            <tbody>
              {wins.map((v) => (
                <tr key={v.id}>
                  <td><a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a></td>
                  <td>{v.channel}</td><td className="num">{short(v.subs)}</td><td className="num">{short(v.views)}</td><td className="num">{v.times_channel_size}×</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r.expansion && niches > 0 && <Expansion data={{ ...r.expansion, items: r.expansion.items.filter((i) => i.opening === 'open') }} region={r.region} language={r.language} to="/hidden" />}
      <p style={{ marginTop: 18 }}><Link className="btn" href="/outliers">See outliers found across all searches</Link></p>
    </>
  );
}

/** One saved keyword result, read through a single question. The same answer as the explorer: no extra YouTube cost when it is saved. */
export function FocusedResearch({ focus, q, region, language }: { focus: Focus; q: string; region: string; language: string }) {
  const [state, setState] = useState<{ status: 'loading' } | { status: 'ok'; data: Exploration } | { status: 'error'; error: Error }>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    explore(q, region, language, controller.signal).then(
      (data) => setState({ status: 'ok', data }),
      (error: Error) => { if (error.name !== 'AbortError') setState({ status: 'error', error }); },
    );
    return () => controller.abort();
  }, [q, region, language, attempt]);

  if (state.status === 'loading') return <div aria-live="polite" aria-busy="true"><p className="sr-only">Looking up what ranks on YouTube. This can take a few seconds.</p><div className="skeleton" style={{ height: 96, width: 380, maxWidth: '100%' }} /><div className="skeleton" style={{ height: 260, marginTop: 18 }} /></div>;
  if (state.status === 'error') {
    const busy = state.error instanceof ApiProblem && (state.error.code === 'BUSY' || state.error.status === 429 || state.error.status === 503);
    return (
      <div className={`alert ${busy ? 'warn' : 'bad'}`} role="alert"><Icon name="alert" /><div><b>{busy ? 'Please try again in a little while' : 'We could not get that result'}</b><p>{state.error.message}</p><button className="btn" style={{ marginTop: 14, color: 'var(--ink)' }} onClick={() => setAttempt((n) => n + 1)}>Try again</button></div></div>
    );
  }
  const r = state.data;
  return (
    <article>
      <h1 className="result-title">{TITLE[focus]}: {r.q}</h1>
      <p style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <span className="pill">{countryByCode(r.region)?.name ?? r.region}</span>
        <span className="note">{r.cached ? `Saved result from ${ageText(r.age_minutes)}` : 'Checked just now'}</span>
      </p>
      {focus === 'publishing' && <Publishing r={r} />}
      {focus === 'niches' && <Niches r={r} />}
      {focus === 'hidden' && <Hidden r={r} />}
      <p style={{ marginTop: 24 }}><Link className="btn" href={`/explore?${new URLSearchParams({ q: r.q, country: r.region, lang: r.language })}`}>Open the full keyword result</Link></p>
      <p className="note" style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)' }}>{r.note}</p>
    </article>
  );
}
