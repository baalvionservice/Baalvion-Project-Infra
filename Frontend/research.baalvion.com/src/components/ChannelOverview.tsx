'use client';

import { Fragment, useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { short } from '@/lib/format';

/* Headline numbers for any public channel. Every figure comes from YouTube's public data; milestones and the comparison are worked out from them. */

interface Progress { value: number; from: number; to: number | null; passed: number; percent: number }
interface Latest { id: string; title: string; published: string; views: number; likes: number; comments: number; short: boolean; compared_with: number; typical_views: number | null; too_early: boolean; change_percent: number | null }
interface Check { label: string; ok: boolean; fix: string | null }
interface Video { id: string; title: string; published: string; views: number; short: boolean; change_percent: number | null; too_early: boolean; checklist: { passed: number; total: number; items: Check[] } }
interface Comment { text: string; likes: number }
interface Comments { read: number; questions: Comment[]; top: Comment[] }
interface Pace { typical_per_video: number | null; average_per_video: number | null; uploads_30d: number; uploads_capped: boolean; month_views: number; day_views: number; lifetime_per_day: number | null; shorts_share: number | null; created: string | null }
interface Niche { name: string | null; clear: boolean; matched: number; of: number; youtube_topics: string[] }
interface Revenue { month_low: number; month_high: number; year_low: number; year_high: number; views: number; priced_as: string; rpm_long: [number, number]; rpm_short: [number, number] }
interface Overview { niche: Niche | null; revenue: Revenue | null; pace: Pace; avatar: string | null; insights: { title: string; text: string }[]; recent: Video[]; youtube_id: string; title: string; handle: string | null; subs: Progress | null; views: Progress; videos: Progress; latest: Latest | null; checked_at: string }

const KEY = 'bv-overview-channel';
const full = (n: number) => n.toLocaleString('en-US');

function Stat({ label, p, unit }: { label: string; p: Progress | null; unit: string }) {
  if (!p) return <div className="ov-stat"><span>{label}</span><b>Hidden</b><small className="muted">This channel hides the figure.</small></div>;
  return (
    <div className="ov-stat">
      <span>{label}</span>
      <b title={full(p.value)}>{p.value >= 100000 ? short(p.value) : full(p.value)}</b>
      <div className="bar" role="progressbar" aria-label={`Progress to the next ${unit} milestone`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent}><i style={{ width: `${Math.max(2, p.percent)}%` }} /></div>
      <small className="muted">{p.to === null ? 'Top milestone reached' : `${short(p.to - p.value)} more to reach ${short(p.to)}`}</small>
    </div>
  );
}

const middle = (list: number[]) => { const x = [...list].sort((m, n) => m - n); const h = Math.floor(x.length / 2); return x.length ? (x.length % 2 ? x[h] : Math.round((x[h - 1] + x[h]) / 2)) : 0; };

/** One bar per recent upload, oldest first, with the usual figure as a line. Runaway hits are cut at three times usual so the rest stay readable. */
function Performance({ list }: { list: Video[] }) {
  const [kind, setKind] = useState<'all' | 'long' | 'short'>('all');
  const [at, setAt] = useState<number | null>(null);
  const shown = list.filter((v) => kind === 'all' || v.short === (kind === 'short')).slice(0, 30).reverse();
  const usual = middle(shown.map((v) => v.views));
  const top = Math.max(1, Math.min(Math.max(...shown.map((v) => v.views), 0), usual * 3 || 1));
  const picked = at === null ? shown[shown.length - 1] : shown[at];
  return (
    <section className="dcard" aria-label="Performance of recent videos">
      <header>
        <h2>Views per video</h2>
        <div className="seg">{([['all', 'All'], ['long', 'Videos'], ['short', 'Shorts']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setAt(null); }}>{l}</button>)}</div>
      </header>
      {shown.length === 0 ? <p className="muted">None in the recent uploads.</p> : (
        <>
          <p className="ov-read">{picked && <><b>{full(picked.views)} views</b> <span>{picked.title}</span></>}</p>
          <div className="ov-bars">
            <i className="ov-usual" style={{ bottom: `${(usual / top) * 100}%` }}><span>Usual {short(usual)}</span></i>
            {shown.map((v, i) => <button key={v.id} type="button" aria-label={`${v.title}: ${full(v.views)} views`} className={`${v.views > top ? 'cut' : ''}${v === picked ? ' on' : ''}`} style={{ height: `${Math.max(2, Math.min(100, (v.views / top) * 100))}%` }} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} />)}
          </div>
          <p className="note ov-axis"><span>Older</span><span>Newest</span></p>
          {shown.some((v) => v.views > top) && <p className="note">Bars with a broken top are above three times the usual figure.</p>}
        </>
      )}
    </section>
  );
}

const cash = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: n < 100 ? 2 : 0 });
const dash = (n: number | null) => (n === null ? '—' : short(n));

function PaceRow({ p }: { p: Pace }) {
  const cells: [string, string, string][] = [
    ['Views per video', dash(p.typical_per_video), `Typical recent upload. All-time average ${dash(p.average_per_video)}.`],
    ['Views per day', p.uploads_30d ? short(p.day_views) : '—', `${p.uploads_30d ? 'From uploads of the last 30 days.' : 'No uploads in the last 30 days.'} All-time average ${dash(p.lifetime_per_day)}.`],
    ['Views per month', p.uploads_30d ? `${short(p.month_views)}${p.uploads_capped ? '+' : ''}` : '—', p.uploads_30d ? 'From uploads of the last 30 days. Older videos are not counted.' : 'No uploads in the last 30 days. Older videos are not counted.'],
    ['Uploads per month', `${p.uploads_30d}${p.uploads_capped ? '+' : ''}`, p.shorts_share === null ? 'Last 30 days.' : `Last 30 days. ${p.shorts_share}% of recent uploads are Shorts.`],
  ];
  return <div className="ov-pace">{cells.map(([l, v, d]) => <div key={l}><span>{l}</span><b>{v}</b><small>{d}</small></div>)}</div>;
}

const usd = (n: number) => `$${n >= 10000 ? short(n) : full(n)}`;
const RATES: Record<string, string> = { finance: 'finance', tech: 'technology', history: 'history', entertainment: 'entertainment', india: 'India', other: 'general' };

/** Our tag for the channel, and our range for what its ads might bring. Both are labelled as ours, never as YouTube's. */
function NicheCard({ niche, revenue }: { niche: Niche; revenue: Revenue | null }) {
  return (
    <section className="dcard" aria-label={revenue ? 'Niche and estimated revenue' : 'Niche'}>
      <header><h2>{revenue ? 'Niche and estimated ad revenue' : 'Niche'}</h2><span className="muted">{revenue ? 'Baalvion estimate, not YouTube data' : 'Our tag, not YouTube data'}</span></header>
      <div className="ov-niche">
        <div>
          <span>Niche (our tag)</span>
          <b>{niche.name ?? 'Mixed or not clear'}</b>
          <small>{niche.name ? `${niche.clear ? 'Clear match' : 'Likely'}: ${niche.matched} of ${niche.of} recent titles and tags use its words.` : 'No one subject stands out in the recent titles and tags.'}{niche.youtube_topics.length > 0 && ` YouTube lists: ${niche.youtube_topics.join(', ')}.`}</small>
        </div>
        {revenue && (
          <>
            <div>
              <span>Per month</span>
              <b>{usd(revenue.month_low)} – {usd(revenue.month_high)}</b>
              <small>On {short(revenue.views)} views of uploads from the last 30 days.</small>
            </div>
            <div>
              <span>Per year at this pace</span>
              <b>{usd(revenue.year_low)} – {usd(revenue.year_high)}</b>
              <small>Twelve times the month.</small>
            </div>
          </>
        )}
      </div>
      {revenue && <p className="note">We assume {RATES[revenue.priced_as] ?? 'general'} rates: ${revenue.rpm_long[0]}–${revenue.rpm_long[1]} per 1,000 views on videos and ${revenue.rpm_short[0]}–${revenue.rpm_short[1]} on Shorts. Real earnings can be far outside this range. Views of older videos, sponsorships and memberships are not counted. YouTube does not publish or approve this figure.</p>}
    </section>
  );
}

/** The person's own rate, typed in. */
function Rpm({ rpm, setRpm, views, setViews }: { rpm: string; setRpm: (x: string) => void; views: string; setViews: (x: string) => void }) {
  const r = Number(rpm); const month = (Number(views) / 1000) * r;
  const ok = rpm !== '' && r > 0;
  return (
    <section className="dcard" aria-label="RPM and earnings">
      <header><h2>RPM and estimated earnings</h2></header>
      <div className="ov-calc">
        <label>Your RPM<input className="input" inputMode="decimal" placeholder="e.g. from YouTube Studio" value={rpm} onChange={(e) => setRpm(e.target.value.replace(/[^0-9.]/g, ''))} /></label>
        <label>Views in a month<input className="input" inputMode="numeric" value={views} onChange={(e) => setViews(e.target.value.replace(/\D/g, ''))} /></label>
        <div><span className="muted">Per day</span><b>{ok ? cash(month / 30) : '—'}</b></div>
        <div><span className="muted">Per month</span><b>{ok ? cash(month) : '—'}</b></div>
        <div><span className="muted">Per year</span><b>{ok ? cash(month * 12) : '—'}</b></div>
      </div>
      <p className="note">Estimates in your RPM&rsquo;s currency. RPM is private: copy yours from YouTube Studio (Analytics, then Revenue). This calculator uses only the rate you type.</p>
    </section>
  );
}

type Row = [string, (o: Overview) => number | null, boolean];
const ROWS: Row[] = [
  ['Subscribers', (o) => o.subs?.value ?? null, true], ['Total views', (o) => o.views.value, true], ['Videos', (o) => o.videos.value, true],
  ['Views per video (typical)', (o) => o.pace.typical_per_video, true], ['Views per day', (o) => o.pace.day_views, true], ['Views per month', (o) => o.pace.month_views, true],
  ['All-time views per day', (o) => o.pace.lifetime_per_day, true], ['Uploads per month', (o) => o.pace.uploads_30d, true], ['Shorts share (%)', (o) => o.pace.shorts_share, false],
];

/** This channel beside up to three others. The highest figure in a row is marked. */
function Compare({ mine }: { mine: Overview }) {
  const [others, setOthers] = useState<Overview[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const all = [mine, ...others];
  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const o = await authed<Overview>(`/api/account/overview?${new URLSearchParams({ channel: input.trim() })}`);
      if (all.some((x) => x.youtube_id === o.youtube_id)) setError('That channel is already in the table.');
      else { setOthers([...others, o]); setInput(''); }
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not read that channel.'); }
    finally { setBusy(false); }
  }
  return (
    <section className="dcard" aria-label="Channel comparison">
      <header><h2>Compare channels</h2></header>
      {others.length < 3 && (
        <form onSubmit={add} className="ov-form">
          <input className="input" aria-label="Channel to compare" placeholder="Another channel link or @handle" value={input} maxLength={200} onChange={(e) => setInput(e.target.value)} />
          <button className="btn btn-primary" disabled={busy || !input.trim()}>{busy ? 'Reading…' : 'Add to table'}</button>
        </form>
      )}
      {error && <p role="alert" className="alert bad">{error}</p>}
      <div className="twrap">
        <table className="ktable ov-cmp">
          <thead><tr><th scope="col">Figure</th>{all.map((o, i) => <th key={o.youtube_id} scope="col" className="num">{o.title}{i > 0 && <button type="button" className="linklike" aria-label={`Remove ${o.title}`} onClick={() => setOthers(others.filter((x) => x.youtube_id !== o.youtube_id))}>Remove</button>}</th>)}</tr></thead>
          <tbody>{ROWS.map(([label, get, rank]) => {
            const values = all.map(get);
            const best = rank && all.length > 1 ? Math.max(...values.map((v) => v ?? -1)) : null;
            return <tr key={label}><th scope="row">{label}</th>{values.map((v, i) => <td key={all[i].youtube_id} className={`num${v !== null && v === best ? ' best' : ''}`}>{v === null ? '—' : full(v)}</td>)}</tr>;
          })}</tbody>
        </table>
      </div>
      <p className="note">Public figures. Real revenue and RPM of other channels are private.</p>
    </section>
  );
}

function LatestVideo({ v }: { v: Latest }) {
  const c = v.change_percent;
  const kind = v.short ? 'Shorts' : 'videos';
  return (
    <section className="dcard ov-latest" aria-label="Latest video">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" width={320} height={180} loading="lazy" />
      <div>
        <h2><a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">{v.title}</a></h2>
        <p className="muted">Published {new Date(v.published).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
        <dl>
          <div><dt>Views</dt><dd>{full(v.views)}</dd></div>
          <div><dt>Likes</dt><dd>{full(v.likes)}</dd></div>
          <div><dt>Comments</dt><dd>{full(v.comments)}</dd></div>
          <div><dt>Against usual</dt><dd className={c === null ? '' : c >= 0 ? 'up' : 'down'}>{c === null ? (v.too_early ? 'Too early' : 'Not enough videos') : `${c > 0 ? '+' : ''}${c}%`}</dd></div>
        </dl>
        {v.typical_views !== null && <p className="note">Usual: {full(v.typical_views)} views, the middle figure of the {v.compared_with} {kind} before it.</p>}
      </div>
    </section>
  );
}

function Comments({ video }: { video: string }) {
  const [data, setData] = useState<Comments | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load() {
    setBusy(true); setError('');
    try { setData(await authed<Comments>(`/api/account/overview/comments?video=${video}`)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not read the comments.'); }
    finally { setBusy(false); }
  }
  const rows = (list: Comment[]) => <ul className="ov-miles">{list.map((c, i) => <li key={i}><span>{c.text}</span><span className="muted">{c.likes} like{c.likes === 1 ? '' : 's'}</span></li>)}</ul>;
  return (
    <section className="dcard" aria-label="Viewer comments">
      <header><h2>What viewers asked on your latest video</h2>{!data && <button className="btn" disabled={busy} onClick={load}>{busy ? 'Reading…' : 'Read comments'}</button>}</header>
      {error && <p role="alert" className="alert bad">{error}</p>}
      {data && (data.read === 0 ? <p className="muted">No comments yet.</p> : (
        <>
          {data.questions.length ? <><p className="muted">Each question is a possible next video.</p>{rows(data.questions)}</> : <p className="muted">No questions in the {data.read} comments read.</p>}
          {data.top.length > 0 && <><h3>Best liked</h3>{rows(data.top)}</>}
        </>
      ))}
    </section>
  );
}

function Videos({ list, rpm }: { list: Video[]; rpm: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, 8);
  return (
    <section className="dcard" aria-label="Recent videos">
      <header><h2>Your recent videos</h2><span className="muted">The checklist is ours, not a YouTube score.</span></header>
      <div className="twrap">
        <table className="ktable ov-vids">
          <thead><tr><th scope="col">Video</th><th scope="col" className="num">Views</th>{rpm > 0 && <th scope="col" className="num">Est. earnings</th>}<th scope="col" className="num">Against usual</th><th scope="col" className="num">Checklist</th></tr></thead>
          <tbody>
            {shown.map((v) => (
              <Fragment key={v.id}>
                <tr>
                  <th scope="row"><div className="ov-row">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`https://i.ytimg.com/vi/${v.id}/default.jpg`} alt="" width={96} height={54} loading="lazy" /><div><a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">{v.title}</a><small>{v.short ? 'Short' : 'Video'} · {new Date(v.published).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</small></div></div></th>
                  <td className="num">{full(v.views)}</td>
                  {rpm > 0 && <td className="num">{cash((v.views / 1000) * rpm)}</td>}
                  <td className="num">{v.change_percent === null ? <span className="muted">{v.too_early ? 'Too early' : '—'}</span> : <span className={`delta ${v.change_percent >= 0 ? 'up' : 'down'}`}>{v.change_percent > 0 ? '+' : ''}{v.change_percent}%</span>}</td>
                  <td className="num"><button className="btn btn-sm" aria-expanded={open === v.id} onClick={() => setOpen(open === v.id ? null : v.id)}>{v.checklist.passed}/{v.checklist.total} {open === v.id ? 'Hide' : 'Fix'}</button></td>
                </tr>
                {open === v.id && (
                  <tr><td colSpan={rpm > 0 ? 5 : 4}><ul className="audit-list">{v.checklist.items.map((c) => <li key={c.label} className={c.ok ? 'audit-good' : 'audit-warn'}><b>{c.ok ? '✓' : '!'} {c.label}</b>{c.fix && <><br /><span className="muted">{c.fix}</span></>}</li>)}</ul></td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {list.length > 8 && <button className="btn" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
    </section>
  );
}

type Tab = 'overview' | 'compare' | 'videos' | 'comments' | 'milestones';
const TABS: [Tab, string][] = [['overview', 'Overview'], ['compare', 'Compare'], ['videos', 'Videos'], ['comments', 'Comments'], ['milestones', 'Milestones']];

export function ChannelOverview({ initial }: { initial?: string }) {
  const [input, setInput] = useState('');
  const [data, setData] = useState<Overview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [rpm, setRpmState] = useState('');
  const [views, setViews] = useState('');
  useEffect(() => { try { setRpmState(localStorage.getItem('bv-rpm') ?? ''); } catch { /* ignore */ } }, []);
  const setRpm = (x: string) => { setRpmState(x); try { localStorage.setItem('bv-rpm', x); } catch { /* ignore */ } };
  useEffect(() => { if (data) setViews(String(data.pace.month_views)); }, [data]);

  async function load(channel: string) {
    setBusy(true); setError('');
    try {
      setData(await authed<Overview>(`/api/account/overview?${new URLSearchParams({ channel })}`));
      try { localStorage.setItem(KEY, channel); } catch { /* storage blocked: just not remembered */ }
    } catch (e) { setData(null); setError(e instanceof Error ? e.message : 'Could not read that channel.'); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    // A connected channel opens first, so nobody has to paste their own link; otherwise the last channel looked at.
    let saved: string | null = initial ?? null;
    if (!saved) { try { saved = localStorage.getItem(KEY); } catch { /* ignore */ } }
    if (saved) { setInput(saved); load(saved); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (e: FormEvent) => { e.preventDefault(); if (input.trim()) load(input.trim()); };

  const milestones = data ? ([['Subscribers', data.subs], ['Total views', data.views], ['Videos', data.videos]] as const).filter(([, p]) => p && p.passed > 0) : [];
  const total = milestones.reduce((n, [, p]) => n + (p?.passed ?? 0), 0);

  return (
    <section className="ov" aria-label="Channel overview">
      <form onSubmit={submit} className="ov-form">
        <input className="input" aria-label="Channel link or handle" placeholder="Your channel link or @handle" value={input} maxLength={200} onChange={(e) => setInput(e.target.value)} />
        <button className="btn btn-primary" disabled={busy || !input.trim()}>{busy ? 'Reading…' : 'Show channel'}</button>
      </form>
      {error && <p role="alert" className="alert bad">{error}</p>}
      {data && (
        <>
          <header className="ov-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {data.avatar && <img src={data.avatar} alt="" width={72} height={72} referrerPolicy="no-referrer" />}
            <div><h2>{data.title}</h2><p>{data.handle} · Public figures from YouTube</p></div>
            <a className="btn" href={`https://www.youtube.com/channel/${data.youtube_id}`} target="_blank" rel="noopener noreferrer">Open on YouTube</a>
          </header>
          <div className="ov-stats">
            <Stat label="Subscribers" p={data.subs} unit="subscriber" />
            <Stat label="Total views" p={data.views} unit="view" />
            <Stat label="Videos" p={data.videos} unit="video" />
          </div>
          <PaceRow p={data.pace} />
          {data.niche && <NicheCard niche={data.niche} revenue={data.revenue} />}
          <Rpm rpm={rpm} setRpm={setRpm} views={views} setViews={setViews} />
          <div className="ov-tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
          {tab === 'overview' && (
            <>
              <Performance key={data.youtube_id} list={data.recent} />
              {data.insights.length > 0 && (
                <section className="dcard" aria-label="Insights">
                  <header><h2>Insights</h2><span className="muted">From recent videos. They show what happened, not why.</span></header>
                  <ul className="ov-insights">{data.insights.map((i) => <li key={i.title}><b>{i.title}</b><span>{i.text}</span></li>)}</ul>
                </section>
              )}
              {data.latest && <LatestVideo v={data.latest} />}
            </>
          )}
          {tab === 'compare' && <Compare key={data.youtube_id} mine={data} />}
          {tab === 'videos' && (data.recent.length > 0 ? <Videos key={data.youtube_id} list={data.recent} rpm={Number(rpm) || 0} /> : <p className="muted">No uploads found.</p>)}
          {tab === 'comments' && (data.latest ? <Comments key={data.latest.id} video={data.latest.id} /> : <p className="muted">No uploads found.</p>)}
          {tab === 'milestones' && (
            <section className="dcard" aria-label="Milestones">
              <header><h2>{total} milestones reached</h2></header>
              <ul className="ov-miles">{milestones.map(([label, p]) => <li key={label}><b>{short(p!.from)} {label.toLowerCase()}</b><span className="muted">{p!.passed} passed</span></li>)}</ul>
              <p className="note">YouTube rounds subscriber counts above 1,000.</p>
            </section>
          )}
        </>
      )}
    </section>
  );
}
