'use client';

import Link from 'next/link';
import { Expansion } from './Expansion';
import { Heatmap } from './Heatmap';
import { Trend } from './Trend';
import { MakeNext } from './MakeNext';
import { ChannelPattern } from './ChannelPattern';
import { bestTimeAdvice, postedLine } from '@/lib/timing';
import { useViewerClock } from '@/lib/useNow';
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

type TabId = 'overview' | 'ideas' | 'videos' | 'timing';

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

/** `sample` is the labelled example on the home page: no tabs, no links to videos, no copy buttons. */
export function ResultView({ r: whole, as: Heading = 'h1', sample = false, actions, view = 'all' }: { r: Exploration; as?: 'h1' | 'h2'; sample?: boolean; actions?: ReactNode; view?: 'all' | 'long' }) {
  // The long-form view keeps the numbers that were already judged on long videos and drops every Shorts row and tile.
  const r = view === 'long' ? { ...whole, ranking: whole.ranking.filter((v) => v.seconds > 180) } : whole;
  const [tab, setTab] = useState<TabId>('overview');
  const clock = useViewerClock();
  const advice = clock ? bestTimeAdvice(r.times, r.region, clock.tz, clock.now) : null;
  const [label, tone] = OPENING[r.opening];
  const hashtags = [...new Set(r.tags.map((t) => t.tag.replace(/\s+/g, '')))].slice(0, 10).map((t) => `#${t}`).join(' ');
  const country = countryByCode(r.region)?.name ?? r.region;
  const usual = r.ranking.some((v) => v.times_usual !== undefined);
  const perHour = r.ranking.some((v) => v.views_per_hour !== undefined);
  const ideas = !sample && r.expansion ? r.expansion.items : [];
  const open = ideas.filter((i) => i.opening === 'open');
  const tabs: [TabId, string, number | null][] = [['overview', 'Overview', null], ['ideas', 'Keyword ideas', ideas.length || null], ['videos', 'Top videos', r.ranking.length || null], ['timing', 'Tags and timing', null]];
  // Every panel stays on the page (printing shows them all); the tabs only choose which one is on screen.
  const panel = (id: TabId) => ({ id: `ex-${id}`, className: 'ex-panel', hidden: !sample && tab !== id, ...(sample ? {} : { role: 'tabpanel' }) });
  const facts: [string, string][] = [
    ['Small-channel wins', String(r.small_wins)], ['Typical views', short(r.median_views)], ['Typical length', r.typical_minutes ? `${r.typical_minutes} min` : '—'],
    ...(view === 'all' ? [['Shorts in results', `${r.shorts_share}%`] as [string, string]] : []), ['Posted last 30 days', `${r.fresh_share}%`],
  ];
  return (
    <article className="ex">
      <header className="ex-hero">
        <div className="result-head">
          <Ring score={r.score} tone={r.opening} />
          <div style={{ flex: 1, minWidth: 240 }}>
            <Heading className="result-title">{r.q}</Heading>
            <p className="ex-pills">
              <span className={`pill ${tone}`}>{label}</span>
              <span className="pill">{country}</span>
              <span className="note">{sample ? `Checked ${new Date(r.taken_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}` : r.cached ? `Saved result from ${ageText(r.age_minutes)}` : 'Checked just now'}</span>
            </p>
          </div>
          {!sample && <span className="ex-actions">{actions}<CopyButton text="" label="Copy link to this result" icon="link" /></span>}
        </div>
        <dl className="ex-facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
        <p className="note">The score is our own rule of thumb from 0 to 100, not a YouTube number. It rises when small channels already win this keyword and falls when large channels own the top.</p>
      </header>

      {!sample && (
        <div className="ov-tabs ex-tabs" role="tablist" aria-label="Result sections">
          {tabs.map(([id, name, count]) => <button key={id} type="button" role="tab" aria-controls={`ex-${id}`} aria-selected={tab === id} onClick={() => setTab(id)}>{name}{count !== null && <span>{count}</span>}</button>)}
        </div>
      )}

      <div {...panel('overview')}>
        <div className="ex-cols">
          {r.verdict && (
            <section className="dcard" aria-labelledby="verdict-h">
              <header><h2 id="verdict-h">Verdict</h2><span className={`pill ${VERDICT[r.verdict.verdict][1]}`}>{VERDICT[r.verdict.verdict][0]}</span></header>
              <ul className="ex-checks">
                {r.verdict.checks.map((c) => (
                  <li key={c.id} className={c.ok ? 'ex-pass' : 'ex-wait'}><i aria-hidden="true">{c.ok ? '✓' : '!'}</i><span><b>{c.title}</b><span className="sr-only">{c.ok ? ', passed' : ', not yet'}</span><small>{c.detail}</small></span></li>
                ))}
              </ul>
              <p className="note">Enter now needs all six to pass. {r.verdict.note}</p>
            </section>
          )}
          {r.breakdown && (
            <section className="dcard" aria-labelledby="breakdown-h">
              <header><h2 id="breakdown-h">Why this score</h2><span className={`pill ${RATING[r.breakdown.rating][1]}`}>{RATING[r.breakdown.rating][0]}</span></header>
              <p className="note">{r.breakdown.confidence} confidence, {r.breakdown.sample.long} long videos read</p>
              <ul className="ex-parts">
                {r.breakdown.parts.map((p) => (
                  <li key={p.id}>
                    <span><span>{p.label}</span><b>{p.score === null ? '—' : p.score}</b></span>
                    <div className="bar" aria-hidden="true"><i style={{ width: `${p.score ?? 0}%` }} /></div>
                    <small>{p.basis}</small>
                  </li>
                ))}
              </ul>
              {r.modes && (
                <div className="ex-modes">
                  <div><span>Long videos</span><b>{r.modes.long.count}</b><small>typical {short(r.modes.long.median_views)} views, {r.modes.long.small_wins} small-channel wins</small></div>
                  {view === 'all' && <div><span>Shorts (judged apart)</span><b>{r.modes.shorts.count}</b><small>typical {short(r.modes.shorts.median_views)} views, {r.modes.shorts.small_wins} small-channel wins</small></div>}
                </div>
              )}
              <p className="note">Audience interest: {r.breakdown.interest.ok ? 'seen' : 'not seen'}, {r.breakdown.interest.basis}. Search demand: not measured. {r.breakdown.demand.note} {r.breakdown.note}</p>
            </section>
          )}
        </div>
        {!sample && <MakeNext r={r} />}
        {!sample && (
          <section className="dcard ex-next" aria-label="Next steps">
            <h2>Next step</h2>
            <p>
              <Link className="btn btn-primary" href={`/ai?${new URLSearchParams({ q: r.q, country: r.region })}#ideas`}>Get 20 video ideas for this keyword</Link>
              <Link className="btn" href={`/analyzer?${new URLSearchParams({ q: r.q, country: r.region })}`}>Check a title for this keyword</Link>
            </p>
          </section>
        )}
        {!sample && <section className="ex-trends"><Trend keywords={[r.q]} region={r.region} language={r.language} /></section>}
      </div>

      <div {...panel('ideas')}>
        {ideas.length === 0 && !sample && <p className="note">No narrower topics came out of these results.</p>}
        {r.expansion && !sample && <section className="dcard"><Expansion data={r.expansion} region={r.region} language={r.language} /></section>}
        {open.length > 0 && <section className="ex-trends"><Trend keywords={[r.q, ...open.slice(0, 4).map((i) => i.phrase)]} region={r.region} language={r.language} title="Compare with the narrower topics that have room" button="Compare 12-month trends" quietIfLocked /></section>}
        {r.related && r.related.length > 0 && (
          <section className="dcard">
            <h2>Related keywords</h2>
            <div className="chips">
              {r.related.map((x) => (
                <Link key={x.phrase} className="chip" href={`/explore?${new URLSearchParams({ q: x.phrase, country: r.region, lang: r.language })}`}>{x.phrase}<small>{plural(x.videos, 'video')}</small></Link>
              ))}
            </div>
            <p className="note">Phrases that keep appearing in the titles and tags of these videos. This shows how the winners word the topic; it is not search volume.</p>
          </section>
        )}
      </div>

      <div {...panel('videos')}>
        <section className="dcard">
          <header><h2>What ranks, in the order YouTube showed it</h2></header>
          {r.ranking.length === 0 ? <p className="note">YouTube returned no videos for this keyword in this country.</p> : (
            <div className="table-wrap">
              <table className="ex-rank">
                <thead><tr><th>#</th><th>Video</th><th>Channel</th><th className="num">Subscribers</th><th className="num">Views</th><th className="num">Views vs channel size</th>{usual && <th className="num">Vs its usual views</th>}{perHour && <th className="num">Views an hour</th>}</tr></thead>
                <tbody>
                  {r.ranking.map((v) => (
                    <tr key={v.id}>
                      <td>{v.rank}</td>
                      <td className="ex-video">{sample ? v.title : (
                        <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/default.jpg`} alt="" width={96} height={54} loading="lazy" />
                          <span>{v.title}</span>
                        </a>
                      )}
                        {!sample && clock && v.published && <small className="ex-posted">{postedLine(v, clock.tz)}</small>}
                        {!sample && v.channel_id && <ChannelPattern channelId={v.channel_id} channel={v.channel} />}
                      </td>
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
        </section>
      </div>

      <div {...panel('timing')}>
        <section className="dcard">
          <h2>Tags and hashtags the videos share</h2>
          {r.tags.length === 0 ? <p className="note">No tag or hashtag is used by two or more of these videos.</p> : (
            <>
              <div className="chips">{r.tags.map((t) => <span key={t.tag} className="chip">{t.tag}<small>{plural(t.videos, 'video')}</small></span>)}</div>
              <p className="ex-copy">
                {!sample && <CopyButton text={hashtags} label="Copy top hashtags" icon="copy" />}
                <span className="note">{hashtags}</span>
              </p>
            </>
          )}
        </section>
        <section className="dcard">
          <h2>When the winning videos were posted</h2>
          {r.times.enough ? (
            <>
              <div className="ex-modes">
                <div><span>Most common days</span><b>{r.times.days?.map((d) => d.day).join(' · ')}</b></div>
                <div><span>Most common hours</span><b>{r.times.hours?.map((h) => hourText(h.hour)).join(' · ')}</b></div>
              </div>
              <p className="note">From {r.times.sample} videos that beat their own channel’s size. {r.times.note}</p>
            </>
          ) : <p className="note">{r.times.note} ({plural(r.times.sample, 'winning video')} found.)</p>}
          {advice && (
            <div className="ex-advice">
              {advice.lines.map((l) => <p key={l}>{l}</p>)}
              <p className="note">{advice.nudge}</p>
            </div>
          )}
          {r.heatmap && <Heatmap data={r.heatmap} />}
        </section>
      </div>

      <p className="note ex-foot">{r.note} Data from the YouTube API, checked {checkedAt(r.taken_at)}.</p>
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
