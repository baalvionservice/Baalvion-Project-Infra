'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchData, sendData, type Me } from '@/lib/api';
import { confirmAction, toast } from './ui/feedback';
import { Alert, Empty, Loading } from './ui/kit';

interface RankedVideo {
  rank: number;
  id: string;
  title: string;
  channel: string;
  subs: number | null;
  views: number;
  seconds: number;
  times_channel_size: number | null;
}
interface TagUse { tag: string; videos: number; avg_views: number }
interface Times {
  enough: boolean;
  sample: number;
  note: string;
  days?: { day: string; videos: number }[];
  hours?: { hour: number; videos: number }[];
}
interface Exploration {
  id: number;
  cached: boolean;
  q: string;
  region: string;
  language: string;
  taken_at: string;
  results: number;
  score: number;
  opening: 'good' | 'possible' | 'hard';
  small_wins: number;
  median_views: number;
  shorts_share: number;
  fresh_share: number;
  typical_minutes: number;
  tags: TagUse[];
  times: Times;
  ranking: RankedVideo[];
  note: string;
  quota?: { used: number; budget: number };
}
interface Trend {
  cached: boolean;
  region: string;
  taken_at: string;
  tags: TagUse[];
  items: { rank: number; id: string; title: string; channel: string; views: number; hashtags: string[] }[];
  note: string;
}
interface Recent { id: number; q: string; region: string; language: string; explored_at: string; score: number | null }

const COUNTRIES: [string, string][] = [
  ['US', 'United States'], ['IN', 'India'], ['GB', 'United Kingdom'], ['CA', 'Canada'], ['AU', 'Australia'], ['DE', 'Germany'], ['FR', 'France'], ['ES', 'Spain'],
  ['IT', 'Italy'], ['BR', 'Brazil'], ['MX', 'Mexico'], ['AR', 'Argentina'], ['ID', 'Indonesia'], ['PH', 'Philippines'], ['VN', 'Vietnam'], ['TH', 'Thailand'],
  ['MY', 'Malaysia'], ['SG', 'Singapore'], ['PK', 'Pakistan'], ['BD', 'Bangladesh'], ['NG', 'Nigeria'], ['ZA', 'South Africa'], ['EG', 'Egypt'], ['SA', 'Saudi Arabia'],
  ['AE', 'United Arab Emirates'], ['TR', 'Turkey'], ['RU', 'Russia'], ['JP', 'Japan'], ['KR', 'South Korea'], ['NZ', 'New Zealand'],
];
const CATEGORIES: [string, string][] = [
  ['', 'Everything'], ['10', 'Music'], ['17', 'Sports'], ['20', 'Gaming'], ['22', 'People and blogs'], ['23', 'Comedy'], ['24', 'Entertainment'],
  ['25', 'News and politics'], ['26', 'How-to and style'], ['27', 'Education'], ['28', 'Science and technology'],
];

const short = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
const hourText = (h: number) => `${String(h).padStart(2, '0')}:00`;
const TONE: Record<string, string> = { good: 'good', possible: 'warn', hard: 'bad' };
const OPENING: Record<string, string> = { good: 'Good opening', possible: 'Possible', hard: 'Hard' };

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Could not copy'); }
}

function Tags({ tags }: { tags: TagUse[] }) {
  if (tags.length === 0) return <p className="muted">No tag or hashtag is used by two or more of these videos.</p>;
  const hashtags = [...new Set(tags.map((t) => t.tag.replace(/\s+/g, '')))].slice(0, 10).map((t) => `#${t}`).join(' ');
  return (
    <>
      <ul className="channelweek">
        {tags.map((t) => <li key={t.tag}><b>{t.tag}</b><span>{t.videos} videos · {short(t.avg_views)} typical views</span></li>)}
      </ul>
      <p><button onClick={() => copy(hashtags)}>Copy the top 10 as hashtags</button> <small className="muted">{hashtags}</small></p>
    </>
  );
}

function Result({ r }: { r: Exploration }) {
  return (
    <section className="block">
      <h3>
        {r.q} <small className="muted">{r.region} · {r.language}</small>{' '}
        <span className={`badge ${TONE[r.opening]}`}>{OPENING[r.opening]}</span>{' '}
        <span className="badge">Opportunity {r.score}/100</span>
      </h3>
      <p className="muted">
        {r.cached ? 'Saved result' : 'Fresh result'} from {new Date(r.taken_at).toLocaleString()}. The score is our own rule of thumb: it rises when small channels already win and falls when large channels own the top.
      </p>
      <p>
        <b>{r.small_wins}</b> {r.small_wins === 1 ? 'video' : 'videos'} from small channels got 10,000+ views · typical views <b>{short(r.median_views)}</b> · <b>{r.typical_minutes}</b> minutes typical · {r.shorts_share}% Shorts · {r.fresh_share}% posted in the last 30 days
      </p>

      <h4>What ranks, in the order YouTube showed it</h4>
      <div className="tablecard">
        <table>
          <thead><tr><th>#</th><th>Video</th><th>Channel</th><th>Subscribers</th><th>Views</th><th>Views vs channel size</th></tr></thead>
          <tbody>
            {r.ranking.map((v) => (
              <tr key={v.id}>
                <td>{v.rank}</td>
                <td><a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">{v.title}</a></td>
                <td>{v.channel}</td>
                <td>{short(v.subs)}</td>
                <td>{short(v.views)}</td>
                <td>{v.times_channel_size ? `${v.times_channel_size}×` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4>Tags and hashtags the videos share</h4>
      <Tags tags={r.tags} />

      <h4>When the winning videos were posted</h4>
      {r.times.enough ? (
        <p>
          Most days: <b>{r.times.days?.map((d) => `${d.day} (${d.videos})`).join(', ')}</b> · most hours: <b>{r.times.hours?.map((h) => `${hourText(h.hour)} (${h.videos})`).join(', ')}</b>{' '}
          <small className="muted">from {r.times.sample} winning videos. {r.times.note}</small>
        </p>
      ) : <p className="muted">{r.times.note} ({r.times.sample} winning videos found.)</p>}
      <p className="muted">{r.note}</p>
    </section>
  );
}

function Trending({ me, refresh }: { me: Me; refresh: () => void }) {
  const [region, setRegion] = useState('US');
  const [category, setCategory] = useState('');
  const [trend, setTrend] = useState<Trend | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canManage = me.permissions.includes('research.manage');

  async function load() {
    setBusy(true);
    try { setTrend(await sendData<Trend>('POST', 'research/trending', { region, category })); setError(''); refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load the trending list'); }
    finally { setBusy(false); }
  }

  return (
    <section className="block">
      <h3>Trending now by country</h3>
      <p className="muted">YouTube&apos;s own most-popular list for a country (1 unit; saved for an hour).</p>
      {canManage && (
        <div className="toolbar">
          <select aria-label="Country" value={region} onChange={(e) => setRegion(e.target.value)}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
          <button disabled={busy} onClick={load}>Show trending</button>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      {trend && (
        <>
          <p className="muted">{trend.cached ? 'Saved' : 'Fresh'} · {new Date(trend.taken_at).toLocaleString()}</p>
          <h4>Tags and hashtags most used in the list</h4>
          <Tags tags={trend.tags} />
          <div className="tablecard">
            <table>
              <thead><tr><th>#</th><th>Video</th><th>Channel</th><th>Views</th><th>Hashtags</th></tr></thead>
              <tbody>
                {trend.items.map((v) => (
                  <tr key={v.id}>
                    <td>{v.rank}</td>
                    <td><a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">{v.title}</a></td>
                    <td>{v.channel}</td>
                    <td>{short(v.views)}</td>
                    <td>{v.hashtags.map((h) => `#${h}`).join(' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export function KeywordExplorer({ me, enabled, reload }: { me: Me; enabled: boolean; reload: () => void }) {
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('US');
  const [language, setLanguage] = useState('en');
  const [result, setResult] = useState<Exploration | null>(null);
  const [recent, setRecent] = useState<Recent[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canManage = me.permissions.includes('research.manage');

  const loadRecent = useCallback(() => {
    fetchData<Recent[]>('research/explores').then(setRecent, () => setRecent([]));
  }, []);
  useEffect(() => { loadRecent(); }, [loadRecent]);

  async function explore(fresh = false) {
    if (!fresh && !(await confirmAction(`Explore "${q.trim()}"? A new search costs about 102 of YouTube's daily units. The same question is free for 24 hours.`, 'Explore'))) return;
    setBusy(true);
    try { setResult(await sendData<Exploration>('POST', 'research/explore', { q, region, language, fresh })); setError(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'That did not work'); }
    finally { setBusy(false); loadRecent(); reload(); }
  }
  async function open(id: number) {
    setBusy(true);
    try { setResult(await fetchData<Exploration>(`research/explores/${id}`)); setError(''); }
    catch { setError('Could not open that result.'); }
    finally { setBusy(false); }
  }

  return (
    <>
      <p className="muted">
        Type a keyword and a country to see who ranks, which tags and hashtags the videos share, whether a small channel has a chance, and when the winners posted.
        It is a snapshot of YouTube&apos;s results: what any viewer sees differs by person, place and time, so nothing here is a guaranteed ranking.
      </p>
      {canManage && (
        <form className="toolbar" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) explore(); }}>
          <input aria-label="Keyword" placeholder="A keyword or topic" value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} style={{ minWidth: '18rem' }} />
          <select aria-label="Country" value={region} onChange={(e) => setRegion(e.target.value)}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
          <input aria-label="Language code" value={language} maxLength={3} onChange={(e) => setLanguage(e.target.value.toLowerCase())} style={{ width: '4rem' }} />
          <button className="primary" disabled={busy || q.trim().length < 2 || !enabled}>Explore</button>
          {result && <button type="button" disabled={busy || !enabled} onClick={() => explore(true)}>Refresh this result</button>}
        </form>
      )}
      {error && <Alert>{error}</Alert>}
      {busy && <Loading />}
      {result && !busy && <Result r={result} />}
      {!result && !busy && <Empty icon="chart" title="Nothing explored yet">{canManage ? 'Type a keyword above.' : 'Ask a manager to explore a keyword, or open a recent one below.'}</Empty>}
      {recent && recent.length > 0 && (
        <section className="block">
          <h3>Recent</h3>
          <ul>
            {recent.map((r) => (
              <li key={r.id}>
                <button className="link" onClick={() => open(r.id)}>{r.q}</button>{' '}
                <small className="muted">{r.region} · {r.language}{r.score !== null ? ` · opportunity ${r.score}` : ''} · {new Date(r.explored_at).toLocaleDateString()}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Trending me={me} refresh={reload} />
    </>
  );
}
