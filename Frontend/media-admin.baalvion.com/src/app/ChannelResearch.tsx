'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchData, sendData, type Me } from '@/lib/api';
import { confirmAction, toast } from './ui/feedback';
import { KeywordExplorer } from './KeywordExplorer';
import { Alert, Empty, Loading, PageHeader, RefreshButton, label } from './ui/kit';

interface Revenue { low: number; high: number; niche: string }
interface Tracked {
  id: number;
  title: string;
  handle: string | null;
  niche: string;
  checked_at: string | null;
  subs?: number | null;
  views_30d?: number;
  uploads_30d?: number;
  typical_views?: number;
  basis?: string;
  revenue?: Revenue;
}
interface Topic { term: string; videos: number; avg_views: number; examples: string[] }
interface Detail extends Tracked {
  content_map: {
    videos: number;
    formats: { shorts: number; long: number };
    length_bands: Record<string, number>;
    days_between_uploads: number | null;
    topics: Topic[];
    series: { name: string; videos: number; views: number }[];
    best: { id: string; title: string; views: number }[];
  } | null;
  history: { at: string; subs: number | null; views: number }[];
}
interface Status { enabled: boolean; quota: { used: number; budget: number; left: number; searches: number; search_budget: number }; niches: string[] }
interface Niche {
  id: number;
  phrase: string;
  language: string;
  region: string;
  scanned_at: string | null;
  results?: number;
  median_views?: number;
  small_wins?: number;
  opening?: 'good' | 'possible' | 'hard';
  top?: { id: string; title: string; channel: string; subs: number | null; views: number; times_channel_size: number | null }[];
}

type Tab = 'channels' | 'niches' | 'explore';

const short = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const ago = (at: string | null) => {
  if (!at) return 'not checked yet';
  const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};
const OPENING: Record<string, string> = { good: 'Good opening', possible: 'Possible', hard: 'Hard' };
const OPENING_TONE: Record<string, string> = { good: 'good', possible: 'warn', hard: 'bad' };

function QuotaLine({ status }: { status: Status }) {
  if (!status.enabled) {
    return <Alert tone="warn">YouTube research is not switched on: the server has no YouTube API key yet. Ask the person who runs the server to add YOUTUBE_API_KEY.</Alert>;
  }
  return <p className="muted">Today&apos;s YouTube allowance: {status.quota.searches.toLocaleString()} of {status.quota.search_budget.toLocaleString()} searches and {status.quota.used.toLocaleString()} of {status.quota.budget.toLocaleString()} units used. A channel check costs about 3 units; a phrase scan one search and a few units.</p>;
}

function ContentMap({ id, close }: { id: number; close: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetchData<Detail>(`research/channels/${id}`).then(setDetail, () => setError('Could not load this channel.'));
  }, [id]);
  if (error) return <Alert>{error}</Alert>;
  if (!detail) return <Loading />;
  const map = detail.content_map;
  return (
    <section className="block">
      <h3>{detail.title} <button className="link" onClick={close}>Close</button></h3>
      {!map || map.videos === 0 ? <Empty icon="film" title="No videos checked yet">Press Check all now to load this channel&apos;s latest videos.</Empty> : (
        <>
          <p className="muted">
            Built from the titles and tags of its latest {map.videos} videos. {map.formats.long} long, {map.formats.shorts} Shorts
            {map.days_between_uploads !== null && `; a video about every ${map.days_between_uploads} days`}.
          </p>
          <h4>What it covers</h4>
          {map.topics.length === 0 ? <p className="muted">No topic appears in two or more videos yet.</p> : (
            <ul className="channelweek">
              {map.topics.map((t) => (
                <li key={t.term}>
                  <b>{t.term}</b>
                  <span>{t.videos} videos · {short(t.avg_views)} typical views</span>
                  <small>{t.examples[0]}</small>
                </li>
              ))}
            </ul>
          )}
          {map.series.length > 0 && (
            <>
              <h4>Series</h4>
              <p>{map.series.map((s) => `${s.name} (${s.videos} videos)`).join(' · ')}</p>
            </>
          )}
          <h4>Its best videos</h4>
          <ul>{map.best.map((b) => <li key={b.id}><a href={`https://www.youtube.com/watch?v=${b.id}`} target="_blank" rel="noopener noreferrer">{b.title}</a> <small className="muted">{short(b.views)} views</small></li>)}</ul>
          <p className="muted">Made from public titles and tags only. It shows what the channel talks about, not why it works.</p>
        </>
      )}
    </section>
  );
}

function Channels({ me, status, reload }: { me: Me; status: Status; reload: () => void }) {
  const [rows, setRows] = useState<Tracked[] | null>(null);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  const [niche, setNiche] = useState('other');
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const canManage = me.permissions.includes('research.manage');

  const load = useCallback(() => {
    fetchData<Tracked[]>('research/channels').then((r) => { setRows(r); setError(''); }, () => setError('Could not load the tracked channels.'));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try { await work(); setError(''); } catch (err) { setError(err instanceof Error ? err.message : 'That did not work'); } finally { setBusy(false); load(); reload(); }
  }

  const add = () => run(async () => {
    await sendData('POST', 'research/channels', { input, niche });
    setInput('');
    toast('Channel added');
  });
  const checkAll = () => run(async () => {
    const result = await sendData<{ checked: number; failed: { title: string; reason: string }[] }>('POST', 'research/channels/refresh', {});
    toast(`${result.checked} checked${result.failed.length ? `, ${result.failed.length} could not be checked` : ''}`);
    if (result.failed.length) setError(result.failed.map((f) => `${f.title}: ${f.reason}`).join(' · '));
  });
  const remove = async (row: Tracked) => {
    if (!(await confirmAction(`Stop tracking ${row.title}? Its saved history is deleted.`, 'Remove'))) return;
    await run(async () => { await sendData('POST', `research/channels/${row.id}/remove`, {}); if (openId === row.id) setOpenId(null); });
  };

  return (
    <>
      <p className="muted">
        Paste any public channel, ours or a competitor&apos;s. YouTube does not share other channels&apos; earnings, so the revenue column is an <b>estimate</b>:
        public views times an assumed earning per 1,000 views for the niche. Read it as a range, never a fact.
      </p>
      {canManage && (
        <form className="toolbar" onSubmit={(e) => { e.preventDefault(); if (input.trim()) add(); }}>
          <input aria-label="Channel link" placeholder="Channel link or @handle" value={input} maxLength={200} onChange={(e) => setInput(e.target.value)} style={{ minWidth: '20rem' }} />
          <select aria-label="Niche" value={niche} onChange={(e) => setNiche(e.target.value)}>{status.niches.map((n) => <option key={n} value={n}>{label(n)}</option>)}</select>
          <button className="primary" disabled={busy || !input.trim() || !status.enabled}>Track channel</button>
          <button type="button" disabled={busy || !status.enabled || !rows?.length} onClick={checkAll}>Check all now</button>
        </form>
      )}
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="network" title="No channels tracked yet">Paste a channel link above to start.</Empty>}
      {rows && rows.length > 0 && (
        <div className="tablecard">
          <table>
            <thead>
              <tr><th>Channel</th><th>Subscribers</th><th>Views a month</th><th>Uploads (30 days)</th><th>Typical views</th><th>Estimated revenue a month</th><th>Checked</th>{canManage && <th />}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><button className="link" onClick={() => setOpenId(openId === r.id ? null : r.id)}>{r.title}</button> <small className="muted">{label(r.niche)}</small></td>
                  <td>{short(r.subs)}</td>
                  <td title={r.basis}>{r.checked_at ? short(r.views_30d) : '—'}</td>
                  <td>{r.checked_at ? r.uploads_30d : '—'}</td>
                  <td>{r.checked_at ? short(r.typical_views) : '—'}</td>
                  <td title={r.basis ? `Based on ${r.basis}` : undefined}>{r.revenue ? `${money(r.revenue.low)} to ${money(r.revenue.high)}` : '—'}</td>
                  <td>{ago(r.checked_at)}</td>
                  {canManage && <td><button disabled={busy} onClick={() => remove(r)}>Remove</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {openId !== null && <ContentMap key={openId} id={openId} close={() => setOpenId(null)} />}
    </>
  );
}

function Niches({ me, status, reload }: { me: Me; status: Status; reload: () => void }) {
  const [rows, setRows] = useState<Niche[] | null>(null);
  const [error, setError] = useState('');
  const [phrase, setPhrase] = useState('');
  const [language, setLanguage] = useState('en');
  const [region, setRegion] = useState('US');
  const [busy, setBusy] = useState(false);
  const [ideas, setIdeas] = useState<{ phrase: string; videos: number; example: string }[]>([]);
  const canManage = me.permissions.includes('research.manage');

  const load = useCallback(() => {
    fetchData<{ phrase: string; videos: number; example: string }[]>('research/niches/suggestions').then(setIdeas, () => setIdeas([]));
    fetchData<Niche[]>('research/niches').then((r) => { setRows(r); setError(''); }, () => setError('Could not load the search phrases.'));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try { await work(); setError(''); } catch (err) { setError(err instanceof Error ? err.message : 'That did not work'); } finally { setBusy(false); load(); reload(); }
  }
  const add = () => run(async () => { await sendData('POST', 'research/niches', { phrase, language, region }); setPhrase(''); toast('Phrase added'); });
  const scan = (id?: number) => run(async () => {
    const result = await sendData<{ scanned: number; failed: { phrase: string; reason: string }[] }>('POST', 'research/niches/scan', id ? { id } : {});
    toast(`${result.scanned} scanned`);
    if (result.failed.length) setError(result.failed.map((f) => `${f.phrase}: ${f.reason}`).join(' · '));
  });
  const remove = async (row: Niche) => {
    if (!(await confirmAction(`Remove the phrase "${row.phrase}"?`, 'Remove'))) return;
    await run(async () => { await sendData('POST', `research/niches/${row.id}/remove`, {}); });
  };

  // Phrases with the best chance for a small channel first.
  const ordered = [...(rows ?? [])].sort((a, b) => (b.small_wins ?? -1) - (a.small_wins ?? -1) || (b.median_views ?? 0) - (a.median_views ?? 0));

  return (
    <>
      <p className="muted">
        Where small channels already win. Each phrase is searched on YouTube and the long videos that came up are compared with their channels&apos; size.
        &quot;Small wins&quot; counts videos with 10,000 or more views from channels under 100,000 subscribers: a sign that the topic, not the channel, is pulling viewers.
      </p>
      {canManage && (
        <form className="toolbar" onSubmit={(e) => { e.preventDefault(); if (phrase.trim().length >= 3) add(); }}>
          <input aria-label="Search phrase" placeholder="A phrase people search for" value={phrase} maxLength={80} onChange={(e) => setPhrase(e.target.value)} style={{ minWidth: '18rem' }} />
          <input aria-label="Language code" value={language} maxLength={3} onChange={(e) => setLanguage(e.target.value.toLowerCase())} style={{ width: '4rem' }} />
          <input aria-label="Region code" value={region} maxLength={2} onChange={(e) => setRegion(e.target.value.toUpperCase())} style={{ width: '4rem' }} />
          <button className="primary" disabled={busy || phrase.trim().length < 3}>Add phrase</button>
          <button type="button" disabled={busy || !status.enabled || !rows?.length} onClick={() => scan()}>Scan the oldest phrases</button>
        </form>
      )}
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="chart" title="No search phrases yet">Add what people search for in a niche, for example &quot;budget tips&quot;.</Empty>}
      {ideas.length > 0 && (
        <section className="block">
          <h3>Phrases worth scanning next</h3>
          <p className="muted">Word pairs that keep appearing in titles of small channels&apos; videos that did well. They cost nothing to suggest; scanning one uses one search.</p>
          <ul className="channelweek">
            {ideas.map((i) => (
              <li key={i.phrase}>
                <b>{i.phrase}</b>
                <span>in {i.videos} winning {i.videos === 1 ? 'title' : 'titles'}</span>
                <small>{i.example}</small>
                {canManage && <button disabled={busy} onClick={() => run(async () => { await sendData('POST', 'research/niches', { phrase: i.phrase, language, region }); toast('Phrase added'); })}>Add phrase</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {ordered.length > 0 && (
        <div className="tablecard">
          <table>
            <thead><tr><th>Phrase</th><th>For a small channel</th><th>Small wins</th><th>Typical views</th><th>An example</th><th>Scanned</th>{canManage && <th />}</tr></thead>
            <tbody>
              {ordered.map((n) => {
                const best = n.top?.find((t) => t.subs !== null && t.subs < 100_000) ?? n.top?.[0];
                return (
                  <tr key={n.id}>
                    <td><b>{n.phrase}</b> <small className="muted">{n.language} · {n.region}</small></td>
                    <td>{n.opening ? <span className={`badge ${OPENING_TONE[n.opening]}`}>{OPENING[n.opening]}</span> : '—'}</td>
                    <td>{n.small_wins ?? '—'}</td>
                    <td>{short(n.median_views)}</td>
                    <td>{best ? <>{best.title} <small className="muted">{best.channel}{best.times_channel_size ? ` · ${best.times_channel_size}× its size` : ''}</small></> : '—'}</td>
                    <td>{ago(n.scanned_at)}</td>
                    {canManage && <td><button disabled={busy || !status.enabled} onClick={() => scan(n.id)}>Scan</button> <button disabled={busy} onClick={() => remove(n)}>Remove</button></td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function ChannelResearch({ me }: { me: Me }) {
  const [tab, setTab] = useState<Tab>('channels');
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    fetchData<Status>('research/status').then((s) => { setStatus(s); setError(''); }, () => setError('Could not load the research status.'));
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <PageHeader title="Channel research" description="Track any channel, see what it covers, and find topics where small channels already win.">
        <RefreshButton onClick={load} />
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!status && !error && <Loading />}
      {status && (
        <>
          <QuotaLine status={status} />
          <div className="segmented" role="group" aria-label="View">
            <button aria-pressed={tab === 'channels'} onClick={() => setTab('channels')}>Tracked channels</button>
            <button aria-pressed={tab === 'niches'} onClick={() => setTab('niches')}>Niche finder</button>
            <button aria-pressed={tab === 'explore'} onClick={() => setTab('explore')}>Keyword explorer</button>
          </div>
          {tab === 'channels' && <Channels me={me} status={status} reload={load} />}
          {tab === 'niches' && <Niches me={me} status={status} reload={load} />}
          {tab === 'explore' && <KeywordExplorer me={me} enabled={status.enabled} reload={load} />}
        </>
      )}
    </>
  );
}
