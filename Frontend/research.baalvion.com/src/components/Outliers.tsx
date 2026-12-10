'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { COUNTRIES, countryByCode, languageFor } from '@/lib/countries';
import { fmtDate, plural, short } from '@/lib/format';

interface Video { id: string; title: string; channel: string; subs: number; views: number; times_channel_size: number; seconds: number; published: string; keyword: string; region: string }
interface Format { key: string; label: string; videos: number; share: number; median_times: number; median_views: number; examples: { id: string; title: string; channel: string; times_channel_size: number }[] }
interface Feed { days: number; total: number; items: Video[]; formats: Format[]; note: string }
interface Change { id: string; title: string; old_title: string; channel: string; keyword: string; region: string; views: number; views_since: number; changed_at: string }
interface Changes { watched: number; since: string | null; items: Change[] }

const TABS = { outliers: 'Outliers', titles: 'Title change winners', formats: 'Formats', thumbnails: 'Thumbnails' } as const;
type Tab = keyof typeof TABS;
const SORTS = { times_channel_size: 'Biggest outlier', views: 'Most views', published: 'Newest', small: 'Smallest channel' } as const;
type Sort = keyof typeof SORTS;
const PAGE = 24;

const watch = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
const thumb = (id: string) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;
const length = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const explore = (v: { keyword: string; region: string }) => `/explore?${new URLSearchParams({ q: v.keyword, country: v.region, lang: languageFor(v.region) })}`;

function useData<D>(path: string | null) {
  const [data, setData] = useState<D | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!path) return;
    let stale = false;
    setData(null); setError('');
    const fail = () => { if (!stale) setError('Could not load this. Please try again.'); };
    fetch(path).then((r) => r.json()).then((b) => { if (!stale) { if (b.success) setData(b.data); else setError(b.error?.message ?? 'Could not load this.'); } }, fail);
    return () => { stale = true; };
  }, [path]);
  return { data, error };
}

const Picture = ({ v }: { v: Video }) => (
  <a className="ds-pic" href={watch(v.id)} target="_blank" rel="noopener noreferrer">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={thumb(v.id)} alt={v.title} width={320} height={180} loading="lazy" />
    <span className="ds-times">{v.times_channel_size}×</span>
    <span className="ds-len">{length(v.seconds)}</span>
  </a>
);

/** Videos that beat their channel's size, the title shapes they share, their thumbnails, and titles that were changed. */
export function Outliers() {
  const [tab, setTab] = useState<Tab>('outliers');
  const [region, setRegion] = useState('ALL');
  const [type, setType] = useState<'long' | 'short' | 'all'>('long');
  const [times, setTimes] = useState(3);
  const [subs, setSubs] = useState(100_000);
  const [views, setViews] = useState(0);
  const [age, setAge] = useState(0);
  const [find, setFind] = useState('');
  const [sort, setSort] = useState<Sort>('times_channel_size');
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t && t in TABS) setTab(t as Tab);
  }, []);
  const open = (t: Tab) => { setTab(t); window.history.replaceState(null, '', t === 'outliers' ? window.location.pathname : `?tab=${t}`); };

  const feed = useData<Feed>(`/api/research/outliers?${new URLSearchParams({ region })}`);
  const changes = useData<Changes>(tab === 'titles' ? `/api/research/title-changes?${new URLSearchParams({ region })}` : null);
  const error = tab === 'titles' ? changes.error : feed.error;
  const loading = !error && (tab === 'titles' ? !changes.data : !feed.data);

  const words = find.trim().toLowerCase();
  const list = (feed.data?.items ?? []).filter((v) => (type === 'all' || (type === 'short') === (v.seconds <= 180))
    && v.times_channel_size >= times && v.subs < subs && v.views >= views
    && (!age || Date.now() - Date.parse(v.published) <= age * 86_400_000)
    && (!words || `${v.title} ${v.channel} ${v.keyword}`.toLowerCase().includes(words)))
    .sort((a, b) => (sort === 'published' ? Date.parse(b.published) - Date.parse(a.published) : sort === 'small' ? a.subs - b.subs : b[sort] - a[sort]));

  const select = (label: string, value: string | number, set: (v: string) => void, options: [string | number, string][]) => (
    <label className="ds-field"><span>{label}</span>
      <select className="input" value={value} onChange={(e) => { set(e.target.value); setShown(PAGE); }}>{options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select>
    </label>
  );
  const empty = (
    <div className="dcard"><b>Nothing here yet for these filters</b><p className="muted">This fills as keywords are searched. Widen the filters, choose all countries, or <Link href="/explore">search a topic</Link>.</p></div>
  );

  return (
    <div className="ds">
      <nav className="seg ds-tabs" aria-label="Discover">
        {(Object.keys(TABS) as Tab[]).map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => open(t)}>{TABS[t]}</button>)}
      </nav>

      <div className="nb-bar ds-bar">
        {select('Country', region, setRegion, [['ALL', 'All countries'], ...COUNTRIES.map((c): [string, string] => [c.code, c.name])])}
        {(tab === 'outliers' || tab === 'thumbnails') && (
          <>
            {select('Format', type, (v) => setType(v as typeof type), [['long', 'Long videos'], ['short', 'Shorts'], ['all', 'Both']])}
            {select('Outlier', times, (v) => setTimes(Number(v)), [[3, '3× or more'], [5, '5× or more'], [10, '10× or more'], [25, '25× or more']])}
            {select('Channel size', subs, (v) => setSubs(Number(v)), [[100_000, 'Under 100K'], [50_000, 'Under 50K'], [10_000, 'Under 10K'], [1000, 'Under 1K']])}
            {select('Views', views, (v) => setViews(Number(v)), [[0, 'Any'], [10_000, '10K or more'], [100_000, '100K or more'], [1_000_000, '1M or more']])}
            {select('Published', age, (v) => setAge(Number(v)), [[0, 'Any time'], [7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']])}
            {select('Sort by', sort, (v) => setSort(v as Sort), Object.entries(SORTS))}
            <label className="ds-field ds-find"><span>Find</span><input className="input" type="search" placeholder="Word in title, channel or topic" value={find} onChange={(e) => { setFind(e.target.value); setShown(PAGE); }} /></label>
          </>
        )}
      </div>

      {error && <p role="alert" className="alert bad">{error}</p>}
      {loading && <div className="skeleton" style={{ height: 240 }} />}

      {tab === 'outliers' && feed.data && (list.length === 0 ? empty : (
        <>
          <p className="muted ds-count">{plural(list.length, 'video')}. The × number is views divided by the channel’s subscribers.</p>
          <div className="nb-grid">
            {list.slice(0, shown).map((v) => (
              <article key={v.id} className="nb-card">
                <Picture v={v} />
                <div className="nb-body">
                  <h2><a href={watch(v.id)} target="_blank" rel="noopener noreferrer">{v.title}</a></h2>
                  <p className="muted ds-meta">{v.channel} · {short(v.subs)} subscribers</p>
                  <p className="ds-meta"><b>{short(v.views)} views</b> · {fmtDate(v.published)} · {countryByCode(v.region)?.name ?? v.region}</p>
                  <div className="nb-actions">
                    <Link className="chip" href={explore(v)}>Topic: {v.keyword}</Link>
                    <Link className="chip" href={`/analyzer?${new URLSearchParams({ q: v.keyword, country: v.region })}`}>Test a title</Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      ))}

      {tab === 'thumbnails' && feed.data && (list.length === 0 ? empty : (
        <>
          <p className="muted ds-count">Thumbnails of {plural(list.length, 'video')} that beat their channel’s size. Study what they do; do not copy them.</p>
          <div className="ds-wall">
            {list.slice(0, shown).map((v) => (
              <figure key={v.id}><Picture v={v} /><figcaption>{v.title}</figcaption></figure>
            ))}
          </div>
        </>
      ))}

      {(tab === 'outliers' || tab === 'thumbnails') && list.length > shown && (
        <button type="button" className="btn btn-ghost ds-more" onClick={() => setShown(shown + PAGE)}>Show more</button>
      )}

      {tab === 'formats' && feed.data && (feed.data.formats.length === 0 ? empty : (
        <>
          <p className="muted ds-count">Title shapes among {plural(feed.data.total, 'outlier video')}. One video can have several. Word-based shapes only recognise English titles. A shape that is common is not proof it causes views.</p>
          <div className="nb-grid">
            {feed.data.formats.map((f) => (
              <article key={f.key} className="dcard">
                <h2 className="ds-h">{f.label}</h2>
                <dl className="ds-stats">
                  <div><dt>Videos</dt><dd>{f.videos}</dd></div>
                  <div><dt>Share</dt><dd>{f.share}%</dd></div>
                  <div><dt>Median outlier</dt><dd>{f.median_times}×</dd></div>
                  <div><dt>Median views</dt><dd>{short(f.median_views)}</dd></div>
                </dl>
                <ul className="ds-ex">{f.examples.map((v) => <li key={v.id}><a href={watch(v.id)} target="_blank" rel="noopener noreferrer">{v.title}</a><small>{v.channel} · {v.times_channel_size}×</small></li>)}</ul>
              </article>
            ))}
          </div>
        </>
      ))}

      {tab === 'titles' && changes.data && (
        <>
          <p className="muted ds-count">
            YouTube keeps no title history, so we can only report changes made while we are watching a video.
            {changes.data.watched > 0 ? ` Watching ${plural(changes.data.watched, 'video')}${changes.data.since ? ` since ${fmtDate(changes.data.since)}` : ''}. ` : ' No videos are being watched yet. '}
            Views after a change are not proof the new title caused them. Thumbnail changes cannot be detected.
          </p>
          {changes.data.items.length === 0 ? <div className="dcard"><b>No title changes seen yet</b><p className="muted">When a watched video’s title changes, it appears here with the old title, the new one and the views gained since.</p></div> : (
            <div className="nb-grid">
              {changes.data.items.map((c) => (
                <article key={c.id} className="nb-card">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <a className="ds-pic" href={watch(c.id)} target="_blank" rel="noopener noreferrer"><img src={thumb(c.id)} alt={c.title} width={320} height={180} loading="lazy" /></a>
                  <div className="nb-body">
                    <p className="ds-old"><small>Before</small>{c.old_title}</p>
                    <h2><small>Now</small><a href={watch(c.id)} target="_blank" rel="noopener noreferrer">{c.title}</a></h2>
                    <p className="ds-meta">{c.channel} · changed {fmtDate(c.changed_at)}</p>
                    <p className="ds-meta"><b>{short(c.views_since)} views since the change</b> · {short(c.views)} in total</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {tab !== 'titles' && feed.data && <p className="note">{feed.data.note}</p>}
    </div>
  );
}
