'use client';

import Link from 'next/link';
import { Expansion } from './Expansion';
import { Heatmap } from './Heatmap';
import { Trend } from './Trend';
import { useEffect, useState, type ReactNode } from 'react';
import { ApiProblem, explore, type Exploration } from '@/lib/api';
import { countryByCode } from '@/lib/countries';
import { ageText, hourText, plural, short } from '@/lib/format';
import { Icon } from './Icon';
import { CopyButton } from './CopyButton';
import { SaveButton } from './Account';

// One fixed zone and language: the server and the visitor's browser must print the same text.
const checkedAt = (iso: string) => `${new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`;

const VERDICT = { enter: ['Enter now', 'good'], wait: ['Wait', 'warn'], avoid: ['Avoid', 'bad'], unclear: ['Not enough to judge', ''] } as const;
const RATING = { excellent: ['Excellent opportunity', 'good'], good: ['Good opportunity', 'good'], moderate: ['Moderate competition', 'warn'], high_competition: ['High competition', 'bad'], avoid: ['Avoid', 'bad'], unclear: ['Not enough to rate', ''] } as const;
const OPENING = { good: ['Good opening', 'good'], possible: ['Possible opening', 'warn'], hard: ['Hard to break into', 'bad'] } as const;
const RING = { good: 'var(--good)', possible: 'var(--warn)', hard: 'var(--bad)' } as const;

export function Ring({ score, tone }: { score: number; tone: keyof typeof RING }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" role="img" aria-label={`Opportunity score ${score} out of 100`}>
      <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <circle cx="48" cy="48" r={r} fill="none" stroke="var(--line)" strokeWidth="9" />
        <circle cx="48" cy="48" r={r} fill="none" stroke={RING[tone]} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} />
      </svg>
      <b aria-hidden="true"><span>{score}<small>of 100</small></span></b>
    </div>
  );
}

/** `sample` is the labelled example on the home page: no links to videos, no copy buttons. */
export function ResultView({ r: whole, as: Heading = 'h1', sample = false, actions, view = 'all' }: { r: Exploration; as?: 'h1' | 'h2'; sample?: boolean; actions?: ReactNode; view?: 'all' | 'long' }) {
  // The long-form view keeps the numbers that were already judged on long videos and drops every Shorts row and tile.
  const r = view === 'long' ? { ...whole, ranking: whole.ranking.filter((v) => v.seconds > 180) } : whole;
  const [label, tone] = OPENING[r.opening];
  const hashtags = [...new Set(r.tags.map((t) => t.tag.replace(/\s+/g, '')))].slice(0, 10).map((t) => `#${t}`).join(' ');
  const country = countryByCode(r.region)?.name ?? r.region;
  const usual = r.ranking.some((v) => v.times_usual !== undefined);
  const perHour = r.ranking.some((v) => v.views_per_hour !== undefined);
  return (
    <article>
      <div className="result-head">
        <Ring score={r.score} tone={r.opening} />
        <div style={{ flex: 1, minWidth: 260 }}>
          <Heading className="result-title">{r.q}</Heading>
          <p style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span className={`pill ${tone}`}>{label}</span>
            <span className="pill">{country}</span>
            <span className="note">{sample ? `Checked ${new Date(r.taken_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}` : r.cached ? `Saved result from ${ageText(r.age_minutes)}` : 'Checked just now'}</span>
          </p>
        </div>
        {!sample && <span style={{ display: 'inline-flex', gap: 10, flexWrap: 'wrap' }}>{actions}<CopyButton text="" label="Copy link to this result" icon="link" /></span>}
      </div>
      <p className="note" style={{ marginTop: 14 }}>
        The score is our own rule of thumb from 0 to 100, not a YouTube number. It rises when small channels already win this keyword and falls when large channels own the top.
      </p>

      <div className="tiles">
        <div className="tile"><small>Small-channel wins</small><b>{r.small_wins}</b></div>
        <div className="tile"><small>Typical views</small><b>{short(r.median_views)}</b></div>
        <div className="tile"><small>Typical length</small><b>{r.typical_minutes ? `${r.typical_minutes} min` : '—'}</b></div>
        {view === 'all' && <div className="tile"><small>Shorts in results</small><b>{r.shorts_share}%</b></div>}
        <div className="tile"><small>Posted last 30 days</small><b>{r.fresh_share}%</b></div>
      </div>

      {r.breakdown && (
        <section aria-labelledby="breakdown-h" style={{ marginTop: 26 }}>
          <h2 id="breakdown-h" className="h4" style={{ marginTop: 0 }}>Why this score: <span className={`pill ${RATING[r.breakdown.rating][1]}`}>{RATING[r.breakdown.rating][0]}</span> <span className="note">{r.breakdown.confidence} confidence, {r.breakdown.sample.long} long videos read</span></h2>
          <div className="tiles">
            {r.breakdown.parts.map((p) => <div className="tile" key={p.id}><small>{p.label}</small><b>{p.score === null ? '—' : p.score}</b><span className="note">{p.basis}</span></div>)}
          </div>
          <p className="note" style={{ marginTop: 10 }}>Audience interest: {r.breakdown.interest.ok ? 'seen' : 'not seen'}, {r.breakdown.interest.basis}. Search demand: not measured. {r.breakdown.demand.note} {r.breakdown.note}</p>
          {r.modes && (
            <div className="tiles" style={{ marginTop: 12 }}>
              <div className="tile"><small>Long videos</small><b>{r.modes.long.count}</b><span className="note">typical {short(r.modes.long.median_views)} views, {r.modes.long.small_wins} small-channel wins</span></div>
              {view === 'all' && <div className="tile"><small>Shorts (judged apart)</small><b>{r.modes.shorts.count}</b><span className="note">typical {short(r.modes.shorts.median_views)} views, {r.modes.shorts.small_wins} small-channel wins</span></div>}
            </div>
          )}
        </section>
      )}

      {!sample && <p style={{ marginTop: 18, display: "flex", gap: 10, flexWrap: "wrap" }}><Link className="btn" href={`/ai?${new URLSearchParams({ q: r.q, country: r.region })}#ideas`}>Get 20 video ideas for this keyword</Link><Link className="btn" href={`/analyzer?${new URLSearchParams({ q: r.q, country: r.region })}`}>Check a title for this keyword</Link></p>}

      {!sample && <Trend keywords={[r.q]} region={r.region} language={r.language} />}
      {!sample && r.expansion && r.expansion.items.filter((i) => i.opening === 'open').length > 0 && (
        <Trend keywords={[r.q, ...r.expansion.items.filter((i) => i.opening === 'open').slice(0, 4).map((i) => i.phrase)]} region={r.region} language={r.language} title="Compare with the narrower topics that have room" button="Compare 12-month trends" />
      )}

      {r.expansion && !sample && <Expansion data={r.expansion} region={r.region} language={r.language} />}

      {r.verdict && (
        <section aria-labelledby="verdict-h" style={{ marginTop: 26 }}>
          <h2 id="verdict-h" className="h4" style={{ marginTop: 0 }}>Verdict: <span className={`pill ${VERDICT[r.verdict.verdict][1]}`}>{VERDICT[r.verdict.verdict][0]}</span></h2>
          <ul style={{ marginTop: 12, display: 'grid', gap: 8 }}>
            {r.verdict.checks.map((c) => (
              <li key={c.id}><span className={`pill ${c.ok ? 'good' : 'warn'}`}>{c.ok ? 'Pass' : 'Not yet'}</span> <b>{c.title}</b><span className="note" style={{ display: 'block', marginTop: 2 }}>{c.detail}</span></li>
            ))}
          </ul>
          <p className="note" style={{ marginTop: 10 }}>Enter now needs all six to pass. {r.verdict.note}</p>
        </section>
      )}

      <h2 className="h4">What ranks, in the order YouTube showed it</h2>
      {r.ranking.length === 0 ? <p className="note">YouTube returned no videos for this keyword in this country.</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Video</th><th>Channel</th><th className="num">Subscribers</th><th className="num">Views</th><th className="num">Views vs channel size</th>{usual && <th className="num">Vs its usual views</th>}{perHour && <th className="num">Views an hour</th>}</tr></thead>
            <tbody>
              {r.ranking.map((v) => (
                <tr key={v.id}>
                  <td>{v.rank}</td>
                  <td>{sample ? v.title : <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">{v.title}</a>}</td>
                  <td>{v.channel}</td>
                  <td className="num">{short(v.subs)}</td>
                  <td className="num">{short(v.views)}</td>
                  <td className="num">{v.times_channel_size ? `${v.times_channel_size}×` : '—'}</td>
                  {usual && <td className="num" title={v.usual_from ? `The median of ${v.usual_from} other recent uploads of the same kind` : undefined}>{v.times_usual ? `${v.times_usual}×` : '—'}</td>}
                  {perHour && <td className="num">{v.views_per_hour === undefined ? '—' : short(v.views_per_hour)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="h4">Tags and hashtags the videos share</h2>
      {r.tags.length === 0 ? <p className="note">No tag or hashtag is used by two or more of these videos.</p> : (
        <>
          <div className="chips">{r.tags.map((t) => <span key={t.tag} className="chip">{t.tag}<small>{plural(t.videos, 'video')}</small></span>)}</div>
          <p style={{ marginTop: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            {!sample && <CopyButton text={hashtags} label="Copy top hashtags" icon="copy" />}
            <span className="note">{hashtags}</span>
          </p>
        </>
      )}

      {r.related && r.related.length > 0 && (
        <>
          <h2 className="h4">Related keywords</h2>
          <div className="chips">
            {r.related.map((x) => (
              <Link key={x.phrase} className="chip" href={`/explore?${new URLSearchParams({ q: x.phrase, country: r.region, lang: r.language })}`}>{x.phrase}<small>{plural(x.videos, 'video')}</small></Link>
            ))}
          </div>
          <p className="note" style={{ marginTop: 10 }}>Phrases that keep appearing in the titles and tags of these videos. This shows how the winners word the topic; it is not search volume.</p>
        </>
      )}

      <h2 className="h4">When the winning videos were posted</h2>
      {r.times.enough ? (
        <>
          <div className="grid g2" style={{ marginTop: 0 }}>
            <div className="card" style={{ padding: 22 }}><small className="note">Most common days</small><p style={{ color: 'var(--ink)', fontSize: 20, fontWeight: 650, marginTop: 6 }}>{r.times.days?.map((d) => d.day).join(' · ')}</p></div>
            <div className="card" style={{ padding: 22 }}><small className="note">Most common hours</small><p style={{ color: 'var(--ink)', fontSize: 20, fontWeight: 650, marginTop: 6 }}>{r.times.hours?.map((h) => hourText(h.hour)).join(' · ')}</p></div>
          </div>
          <p className="note" style={{ marginTop: 10 }}>From {r.times.sample} videos that beat their own channel’s size. {r.times.note}</p>
        </>
      ) : <p className="note">{r.times.note} ({plural(r.times.sample, 'winning video')} found.)</p>}
      {r.heatmap && <Heatmap data={r.heatmap} />}

      <p className="note" style={{ marginTop: 36, paddingTop: 20, borderTop: '1px solid var(--line)' }}>
        {r.note} Data from the YouTube API, checked {checkedAt(r.taken_at)}.
      </p>
    </article>
  );
}

function Loading() {
  return (
    <div aria-live="polite" aria-busy="true">
      <p className="sr-only">Looking up what ranks on YouTube. This can take a few seconds.</p>
      <div className="skeleton" style={{ height: 96, width: 380, maxWidth: '100%' }} />
      <div className="tiles">{Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton" style={{ height: 78 }} />)}</div>
      <div className="skeleton" style={{ height: 320 }} />
    </div>
  );
}

function Problem({ error, retry }: { error: ApiProblem | Error; retry: () => void }) {
  const busy = error instanceof ApiProblem && (error.code === 'BUSY' || error.status === 429 || error.status === 503);
  return (
    <div className={`alert ${busy ? 'warn' : 'bad'}`} role="alert">
      <Icon name="alert" />
      <div>
        <b>{busy ? 'Please try again in a little while' : 'We could not get that result'}</b>
        <p>{error.message}</p>
        <button className="btn" style={{ marginTop: 14, color: 'var(--ink)' }} onClick={retry}>Try again</button>
      </div>
    </div>
  );
}

export function Results({ q, region, language, view = 'all' }: { q: string; region: string; language: string; view?: 'all' | 'long' }) {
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

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <Problem error={state.error} retry={() => setAttempt((n) => n + 1)} />;
  return <ResultView r={state.data} view={view} actions={<SaveButton q={q} region={region} language={language} />} />;
}
