'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { COUNTRIES, countryByCode } from '@/lib/countries';
import { short } from '@/lib/format';
import { NICHE_IDEAS, nicheCount } from '@/content/nicheIdeas';

interface Card {
  q: string; region: string; language: string; verdict: 'enter' | 'wait' | 'avoid'; score: number; passed: number; total: number;
  checks: { title: string; ok: boolean; detail: string }[]; small_wins: number; median_views: number; ease: number | null; channels: number;
  videos: { id: string; title: string }[]; checked_at: string;
}

const VERDICT = { enter: ['Enter now', 'good'], wait: ['Wait', 'warn'], avoid: ['Avoid', 'bad'] } as const;
const SORTS = { score: 'Highest score', small_wins: 'Most small-channel wins', median_views: 'Most views', ease: 'Easiest to rank', checked_at: 'Newest' } as const;
type Sort = keyof typeof SORTS;
interface Rise { q: string; region: string; language: string; days: number; score_change: number; wins_change: number; from: { score: number; small_wins: number }; to: { score: number; small_wins: number } }

/** Every keyword searched lately with its verdict, so a creator can pick a topic without guessing what to type. */
export function NicheBoard() {
  const [region, setRegion] = useState('ALL');
  const [verdict, setVerdict] = useState<'all' | Card['verdict']>('all');
  const [find, setFind] = useState('');
  const [sort, setSort] = useState<Sort>('score');
  const [items, setItems] = useState<Card[] | null>(null);
  const [error, setError] = useState('');
  const [rising, setRising] = useState<{ items: Rise[]; note: string } | null>(null);

  useEffect(() => {
    setItems(null); setError('');
    fetch(`/api/research/niches?${new URLSearchParams({ region })}`)
      .then((r) => r.json())
      .then((b) => (b.success ? setItems(b.data.items) : setError(b.error?.message ?? 'Could not load the niches.')), () => setError('Could not load the niches.'));
  }, [region]);
  useEffect(() => {
    setRising(null);
    fetch(`/api/research/rising?${new URLSearchParams({ region: region === 'ALL' ? 'US' : region })}`)
      .then((r) => r.json())
      .then((b) => setRising(b.success ? b.data : { items: [], note: '' }), () => setRising({ items: [], note: '' }));
  }, [region]);

  const [area, setArea] = useState(NICHE_IDEAS[0].area);
  const ideaRegion = region === 'ALL' ? 'US' : region;
  const found = (items ?? []).filter((c) => c.q.includes(find.trim().toLowerCase()));
  const count = (v: Card['verdict']) => found.filter((c) => c.verdict === v).length;
  const shown = found.filter((c) => verdict === 'all' || c.verdict === verdict)
    .sort((a, b) => (sort === 'checked_at' ? Date.parse(b.checked_at) - Date.parse(a.checked_at) : (b[sort] ?? -1) - (a[sort] ?? -1)));

  return (
    <div className="wrap nb">
      <header>
        <h1>Niche board</h1>
        <p className="muted">Topics searched here in the last 30 days, each with our verdict and the videos behind it. A reading of up to 50 search results per topic, not of all of YouTube, and never a promise of views.</p>
      </header>
      <section className="nb-ideas" aria-labelledby="nb-ideas-h">
        <h2 id="nb-ideas-h">Start from an idea</h2>
        <p className="muted">The board below lists only topics searched here in the last 30 days, so it grows as people search. These {nicheCount} starting topics cover the main areas of YouTube. Pick one to run a real check now. They are ideas, not verdicts: no score is attached until you check. The ideas are in English; in the explorer you can type a keyword in any language.</p>
        <div className="seg nb-areas" role="group" aria-label="Area">
          {NICHE_IDEAS.map((a) => <button key={a.area} type="button" aria-pressed={area === a.area} onClick={() => setArea(a.area)}>{a.area}</button>)}
        </div>
        <ul className="nb-chips">
          {(NICHE_IDEAS.find((a) => a.area === area)?.topics ?? []).map((t) => (
            <li key={t}><Link className="chip" href={`/explore?${new URLSearchParams({ q: t, country: ideaRegion, lang: 'en' })}`}>{t}</Link></li>
          ))}
        </ul>
      </section>
      <div className="nb-bar">
        <input className="input" type="search" aria-label="Find a niche" placeholder="Find a niche" value={find} onChange={(e) => setFind(e.target.value)} />
        <div className="seg" role="group" aria-label="Verdict">
          {([['all', `All ${found.length}`], ['enter', `Enter now ${count('enter')}`], ['wait', `Wait ${count('wait')}`], ['avoid', `Avoid ${count('avoid')}`]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={verdict === k} onClick={() => setVerdict(k)}>{l}</button>)}
        </div>
        <select className="input" aria-label="Country" value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="ALL">All countries</option>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
        <select className="input" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {Object.entries(SORTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {rising && (
        <section className="dcard nb-rising" aria-labelledby="rising-h">
          <h2 id="rising-h">Rising now in {region === 'ALL' ? 'the US' : countryByCode(region)?.name ?? region}</h2>
          {rising.items.length === 0 ? <p className="note">Nothing is clearly rising yet. A topic is listed once the same keyword has been checked at least a week apart and its score or its small-channel wins went up. {rising.note}</p> : (
            <>
              <ul>
                {rising.items.map((x) => (
                  <li key={`${x.q}|${x.region}`}>
                    <b>{x.q}</b>
                    <small>Score {x.from.score} to {x.to.score} over {x.days} days · {x.to.small_wins} small-channel wins now{x.wins_change > 0 ? ` (+${x.wins_change})` : ''}</small>
                    <Link className="btn btn-sm" href={`/explore?${new URLSearchParams({ q: x.q, country: x.region, lang: x.language })}`}>Open research</Link>
                  </li>
                ))}
              </ul>
              <p className="note">{rising.note}</p>
            </>
          )}
        </section>
      )}
      {error && <p role="alert" className="alert bad">{error}</p>}
      {!items && !error && <div className="skeleton" style={{ height: 320 }} />}
      {items && shown.length === 0 && (
        <div className="card" style={{ textAlign: 'center' }}>
          <p>{region === 'ALL' || find ? 'No niche matches yet. Search a topic and it appears here once there are enough videos to judge it.' : `Nobody has searched a topic for ${countryByCode(region)?.name ?? region} in the last 30 days yet, so there is nothing to show here.`}</p>
          <p style={{ marginTop: 14, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {region !== 'ALL' && <button type="button" className="btn" onClick={() => setRegion('ALL')}>Show all countries</button>}
            <Link href={`/explore?country=${ideaRegion}`} className="btn btn-primary">Search a topic{region !== 'ALL' ? ` in ${countryByCode(region)?.name ?? region}` : ''}</Link>
          </p>
          {region !== 'ALL' && <p className="note" style={{ marginTop: 10 }}>Or pick an idea above: it runs a real check for {countryByCode(region)?.name ?? region} and the topic joins this board.</p>}
        </div>
      )}
      <div className="nb-grid">
        {shown.map((c) => {
          const open = `/explore?${new URLSearchParams({ q: c.q, country: c.region, lang: c.language })}`;
          return (
            <article key={`${c.q}|${c.region}`} className="nb-card">
              <div className="nb-thumbs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.videos.map((v) => <a key={v.id} href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer"><img src={`https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/mqdefault.jpg`} alt={v.title} width={320} height={180} loading="lazy" /></a>)}
              </div>
              <div className="nb-body">
                <header>
                  <div><h2>{c.q}</h2><p>{countryByCode(c.region)?.name ?? c.region} · {c.channels} channels in the results</p></div>
                  <span className={`pill ${VERDICT[c.verdict][1]}`}>{VERDICT[c.verdict][0]} · {c.score}</span>
                </header>
                <dl className="ex-facts">
                  <div><dt>Small wins</dt><dd>{c.small_wins}</dd></div>
                  <div><dt>Ease of ranking</dt><dd>{c.ease ?? '—'}</dd></div>
                  <div><dt>Typical views</dt><dd>{short(c.median_views)}</dd></div>
                </dl>
                <details>
                  <summary>{c.passed} of {c.total} checks passed</summary>
                  <ul className="ex-checks">{c.checks.map((k) => <li key={k.title} className={k.ok ? 'ex-pass' : 'ex-wait'}><i aria-hidden="true">{k.ok ? '✓' : '!'}</i><span><b>{k.title}</b><span className="sr-only">{k.ok ? ', passed' : ', not yet'}</span><small>{k.detail}</small></span></li>)}</ul>
                </details>
                <div className="nb-actions">
                  <Link className="btn btn-primary btn-sm" href={open}>Open research</Link>
                  <Link className="btn btn-sm" href={`/ai?${new URLSearchParams({ q: c.q, country: c.region })}#ideas`}>Video ideas</Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
