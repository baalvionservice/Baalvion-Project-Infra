'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { WeeklySummary } from './WeeklySummary';
import { SetupScore } from './SetupScore';
import { StreakCard } from './StreakCard';
import { authed } from '@/lib/auth';
import { explore } from '@/lib/api';
import { short } from '@/lib/format';
import { AccessBanner, TrialEnded, type Access } from './Growth';

/* The first screen after a channel is connected. Every figure is the person's own, read from YouTube Analytics and YouTube's public data.
   Anything we cannot know is left out and the page says what would unlock it. Nothing here is estimated or invented. */

export interface HomeChannel { id: number; title: string; views: number; watch_hours: number; subs_net: number; revenue: number | null; rpm: number | null; revenue_allowed: boolean; last_synced_at: string | null; note: string | null; days: number; youtube_channel_id?: string }
interface Daily { day: string; views: number; revenue: number | null }
interface Latest { id: string; title: string; views: number; short: boolean; typical_views: number | null; too_early: boolean; change_percent: number | null; compared_with: number }
interface Recent { id: string; title: string; views: number; short: boolean; change_percent: number | null; too_early: boolean }
interface Overview { avatar: string | null; handle: string | null; title: string; youtube_id: string; subs: { value: number; to: number | null } | null; pace: { typical_per_video: number | null; uploads_30d: number }; latest: Latest | null; recent: Recent[]; insights: { title: string; text: string }[] }
interface PlanBrief { name: string; plan: string; access: Access | null; can_upgrade: boolean }
interface Similar { name: string; id: string | null; subs: number | null; views: number; video: string }

const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const STOP = new Set('the and for with that this from your you are was were what how why who when where best top new video videos vlog shorts short full part episode official live how-to about into over than then them they their have has had not but can will just more most make made out our all any one two get got use using'.split(' '));

/** The most used words in recent titles: real topics this channel already covers, offered as search chips. */
export function topicsFrom(titles: string[], limit = 6): string[] {
  const count = new Map<string, number>();
  for (const t of titles) {
    const seen = new Set<string>();
    for (const w of t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/)) {
      if (w.length < 4 || STOP.has(w) || /^\d+$/.test(w) || seen.has(w)) continue;
      seen.add(w); count.set(w, (count.get(w) ?? 0) + 1);
    }
  }
  return [...count.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([w]) => w);
}

/** Views in the last 14 days against the 14 before, only when 28 days are there. */
export function change(daily: Daily[]): { recent: number; before: number; percent: number | null; best: Daily | null } {
  const rows = [...daily].sort((a, b) => a.day.localeCompare(b.day));
  const last = rows.slice(-14); const prev = rows.slice(-28, -14);
  const sum = (l: Daily[]) => l.reduce((n, r) => n + r.views, 0);
  const recent = sum(last); const before = sum(prev);
  const best = rows.reduce<Daily | null>((m, r) => (!m || r.views > m.views ? r : m), null);
  return { recent, before, percent: prev.length >= 14 && before > 0 ? Math.round((recent / before - 1) * 100) : null, best };
}

const Skel = ({ h }: { h: number }) => <div className="skeleton" style={{ height: h, borderRadius: 12 }} />;

export function ChannelHome({ channel, revenueBusy, onRevenue, onRefresh }: { channel: HomeChannel; revenueBusy: boolean; onRevenue: () => void; onRefresh: () => Promise<void> | void }) {
  const [daily, setDaily] = useState<Daily[] | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewError, setOverviewError] = useState('');
  const [plan, setPlan] = useState<PlanBrief | null>(null);
  const [tracked, setTracked] = useState<number | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [weeklyOn, setWeeklyOn] = useState<boolean | null>(null);
  const synced = Boolean(channel.last_synced_at);

  // The first read from Google takes a moment: ask again every few seconds, for about a minute, until it has landed.
  useEffect(() => {
    if (synced) return;
    let tries = 0;
    const timer = setInterval(() => { tries += 1; if (tries > 10) clearInterval(timer); else void onRefresh(); }, 6000);
    return () => clearInterval(timer);
  }, [synced, onRefresh]);

  useEffect(() => {
    if (!synced) return;
    authed<{ daily: Daily[] }>(`/api/account/channels/${channel.id}`).then((d) => setDaily(d.daily), () => setDaily([]));
  }, [channel.id, channel.last_synced_at, synced]);

  useEffect(() => {
    authed<PlanBrief>('/api/account/plan').then(setPlan, () => setPlan(null));
    authed<{ items: unknown[] }>('/api/account/tracked').then((r) => setTracked(r.items.length), () => setTracked(null));
    authed<{ items?: unknown[] } | unknown[]>('/api/account/saved').then((r) => setSaved(Array.isArray(r) ? r.length : (r.items?.length ?? 0)), () => setSaved(null));
    authed<{ weekly_summary: boolean }>('/api/account/email-prefs').then((r) => setWeeklyOn(r.weekly_summary), () => setWeeklyOn(null));
  }, []);

  useEffect(() => {
    if (!channel.youtube_channel_id) return;
    setOverviewError('');
    authed<Overview>(`/api/account/overview?${new URLSearchParams({ channel: channel.youtube_channel_id })}`).then(setOverview, (e) => setOverviewError(e instanceof Error ? e.message : 'Could not read your public channel figures.'));
  }, [channel.youtube_channel_id]);

  const trend = useMemo(() => (daily ? change(daily) : null), [daily]);
  const topics = useMemo(() => topicsFrom((overview?.recent ?? []).map((v) => v.title)), [overview]);
  const month = channel.revenue_allowed && channel.revenue !== null && channel.days >= 28 ? channel.revenue : null;

  // Channels in the same topic, found by searching a topic this channel already covers. A real YouTube search, shown as it came back.
  const [topic, setTopic] = useState('');
  const [similar, setSimilar] = useState<Similar[] | null>(null);
  const [finding, setFinding] = useState(false);
  const [findError, setFindError] = useState('');
  const [added, setAdded] = useState<Record<string, string>>({});
  async function find(t: string) {
    setTopic(t); setFinding(true); setFindError(''); setSimilar(null);
    try {
      const r = await explore(t, 'US', 'en');
      const seen = new Map<string, Similar>();
      for (const v of r.ranking as (typeof r.ranking[number] & { channel_id?: string })[]) {
        const key = v.channel_id ?? v.channel;
        if (v.channel === channel.title || seen.has(key)) continue;
        seen.set(key, { name: v.channel, id: v.channel_id ?? null, subs: v.subs, views: v.views, video: v.id });
      }
      setSimilar([...seen.values()].slice(0, 6));
    } catch (e) { setFindError(e instanceof Error ? e.message : 'The search did not work. Please try again.'); }
    finally { setFinding(false); }
  }
  async function track(s: Similar) {
    if (!s.id) return;
    setAdded((a) => ({ ...a, [s.id as string]: 'Adding…' }));
    try { await authed('/api/account/tracked', { method: 'POST', body: JSON.stringify({ input: s.id }) }); setAdded((a) => ({ ...a, [s.id as string]: 'Tracking' })); setTracked((n) => (n ?? 0) + 1); }
    catch (e) { setAdded((a) => ({ ...a, [s.id as string]: e instanceof Error ? e.message : 'Could not add it.' })); }
  }

  const latest = overview?.latest ?? null;
  const next: { text: string; action: React.ReactNode }[] = [];
  if (!channel.revenue_allowed) next.push({ text: 'See your real earnings and RPM, straight from YouTube.', action: <button className="btn btn-primary btn-sm" disabled={revenueBusy} onClick={onRevenue}>Show my earnings</button> });
  if (latest && !latest.too_early && latest.change_percent !== null && latest.change_percent < 0) next.push({ text: `Your newest video is ${Math.abs(latest.change_percent)}% below your usual. Check its title, description and tags.`, action: <Link className="btn btn-sm" href="#report">Open the video checklist</Link> });
  if (tracked === 0) next.push({ text: 'Follow two or three channels in your topic to see how you compare.', action: topics.length ? <a className="btn btn-sm" href="#topic">Find channels</a> : <Link className="btn btn-sm" href="/compare">Compare channels</Link> });
  if (saved === 0) next.push({ text: 'Check a keyword before your next video to see how open the topic is.', action: <Link className="btn btn-sm" href="/explore">Check a keyword</Link> });
  next.push({ text: 'Get a plain-language health check of your channel.', action: <Link className="btn btn-sm" href="/audit">Open the audit</Link> });
  const doNext = next.slice(0, 3);

  return (
    <div className="ch-home">
      <section className="dcard ch-hero" aria-label="Your channel">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {overview?.avatar ? <img src={overview.avatar} alt="" width={72} height={72} referrerPolicy="no-referrer" /> : <div className="ch-avatar" aria-hidden="true">{channel.title.slice(0, 1).toUpperCase()}</div>}
        <div>
          <p className="ch-kicker">Your channel is connected</p>
          <h2>{channel.title}</h2>
          <p className="muted">{overview?.handle ? `${overview.handle} · ` : ''}{overview?.subs ? `${short(overview.subs.value)} subscribers · ` : ''}read-only access, you can disconnect any time</p>
        </div>
      </section>

      {plan?.access && <AccessBanner access={plan.access} />}
      {plan && !plan.access && <TrialEnded onFree={plan.plan === 'free'} limits={null} />}

      {!synced && (
        <section className="dcard" role="status" aria-live="polite">
          <header><h2>Reading your numbers from YouTube</h2></header>
          <Skel h={70} />
          <p className="note">This usually takes under a minute. This page updates by itself.{channel.note ? ` ${channel.note}` : ''}</p>
          <p><button className="btn btn-sm" onClick={() => void onRefresh()}>Check again</button></p>
        </section>
      )}

      {synced && (
        <section className="dcard" aria-label="Your last 28 days">
          <header><h2>Your last 28 days</h2><span className="muted">From YouTube Analytics</span></header>
          <div className="tiles">
            <div className="tile"><small>Views</small><b>{short(channel.views)}</b>
              {trend?.percent !== null && trend ? <small className={trend.percent >= 0 ? 'good' : 'bad'}>{trend.percent >= 0 ? '▲' : '▼'} {Math.abs(trend.percent)}% vs the 14 days before</small> : <small className="muted">{daily ? 'Needs 28 days of data to compare' : ' '}</small>}</div>
            <div className="tile"><small>Watch hours</small><b>{channel.watch_hours.toLocaleString('en-US')}</b></div>
            <div className="tile"><small>Subscribers gained</small><b>{channel.subs_net >= 0 ? '+' : ''}{channel.subs_net}</b></div>
            <div className="tile"><small>Best day</small><b>{trend?.best ? short(trend.best.views) : '—'}</b><small className="muted">{trend?.best ? new Date(trend.best.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ' '}</small></div>
          </div>
        </section>
      )}

      {latest && (
        <section className="dcard" aria-label="Your newest video">
          <header><h2>Your newest video</h2><span className="muted">{latest.short ? 'Short' : 'Long video'}</span></header>
          <p><a href={`https://www.youtube.com/watch?v=${latest.id}`} target="_blank" rel="noopener noreferrer"><b>{latest.title}</b></a></p>
          <p>
            {short(latest.views)} views so far.{' '}
            {latest.too_early ? 'It is under 48 hours old, so it is too early to compare.'
              : latest.typical_views && latest.change_percent !== null ? <>Your usual for this kind of video is {short(latest.typical_views)}, so this one is <b>{Math.abs(latest.change_percent)}% {latest.change_percent >= 0 ? 'above' : 'below'}</b> it.</>
                : 'There are not enough earlier videos of this kind to compare yet.'}
          </p>
        </section>
      )}
      {overviewError && <p className="note">{overviewError}</p>}

      <section className="dcard" aria-label="Your earnings">
        <header><h2>Your earnings</h2><span className="muted">{channel.revenue_allowed ? 'Real figures from YouTube' : 'Private to you'}</span></header>
        {channel.revenue_allowed ? (
          <div className="tiles">
            <div className="tile"><small>Revenue, last 28 days</small><b>{channel.revenue === null ? '—' : usd(channel.revenue)}</b></div>
            <div className="tile"><small>Your RPM (per 1,000 views)</small><b>{channel.rpm === null ? '—' : usd(channel.rpm)}</b></div>
            <div className="tile"><small>If the next 28 days match</small><b>{month === null ? '—' : usd(month)}</b><small className="muted">Your last 28 days, repeated. Not a forecast.</small></div>
          </div>
        ) : (
          <>
            <p>Your real RPM and revenue are in YouTube Analytics, and only you can see them. Allow one more read-only permission and we will show them here next to your views, so you can see which videos actually pay.</p>
            <p><button className="btn btn-primary" disabled={revenueBusy} onClick={onRevenue}>{revenueBusy ? 'Opening Google…' : 'Show my real earnings'}</button> <span className="note">We never estimate revenue for you.</span></p>
          </>
        )}
      </section>

      <section className="dcard" id="topic" aria-label="Channels in your topic">
        <header><h2>Channels in your topic</h2><span className="muted">From a real YouTube search</span></header>
        {topics.length === 0 ? <p className="muted">Pick a topic from your own videos once a few more are public. Or <Link href="/compare">compare any channel</Link> by its link.</p> : (
          <>
            <p>These words come up most in your titles. Choose one to see who else ranks for it.</p>
            <p className="ch-chips">{topics.map((t) => <button key={t} type="button" className="btn btn-sm" aria-pressed={topic === t} disabled={finding} onClick={() => void find(t)}>{t}</button>)}</p>
          </>
        )}
        {finding && <Skel h={80} />}
        {findError && <p role="alert" className="alert bad">{findError}</p>}
        {similar && (similar.length === 0 ? <p className="muted">No other channels came back for “{topic}”.</p> : (
          <ul className="ch-list">
            {similar.map((s) => (
              <li key={s.id ?? s.name}>
                <span><b>{s.name}</b> <span className="muted">{s.subs !== null ? `${short(s.subs)} subscribers` : 'subscribers hidden'} · top result has {short(s.views)} views</span></span>
                <span>
                  <a className="btn btn-sm" href={`https://www.youtube.com/watch?v=${s.video}`} target="_blank" rel="noopener noreferrer">Watch</a>{' '}
                  {s.id && (added[s.id] ? <span className="note">{added[s.id]}</span> : <button className="btn btn-sm btn-primary" onClick={() => void track(s)}>Track</button>)}
                </span>
              </li>
            ))}
          </ul>
        ))}
        {similar && <p className="note">Found by searching “{topic}”. This shows who YouTube returns for the topic, not a verdict on who is similar to you.</p>}
      </section>

      {tracked !== null && saved !== null && weeklyOn !== null && (
        <SetupScore steps={[
          { done: true, label: 'Connect your channel' },
          { done: synced, label: 'Read your numbers from YouTube' },
          { done: channel.revenue_allowed, label: 'Show your real earnings', action: <button className="btn btn-sm" disabled={revenueBusy} onClick={onRevenue}>Show my earnings</button> },
          { done: tracked > 0, label: 'Follow a channel in your topic', action: <a className="btn btn-sm" href="#topic">Find channels</a> },
          { done: saved > 0, label: 'Check a keyword', action: <Link className="btn btn-sm" href="/explore">Check a keyword</Link> },
          { done: weeklyOn, label: 'Turn on the weekly summary', action: <a className="btn btn-sm" href="#weekly">Turn it on</a> },
        ]} />
      )}

      <StreakCard />

      <WeeklySummary />

      <section className="dcard" aria-label="What to do next">
        <header><h2>What to do next</h2></header>
        <ul className="ch-list">{doNext.map((n) => <li key={n.text}><span>{n.text}</span><span>{n.action}</span></li>)}</ul>
      </section>

      {plan && plan.plan === 'free' && !plan.access && (
        <section className="dcard" aria-label="Pro">
          <header><h2>Go further with Pro</h2></header>
          <p>You are on the Free plan. Pro adds AI title and thumbnail help, a thumbnail maker, more tracked channels and more saved keywords.</p>
          <p><Link className="btn btn-primary" href="/plan">See Pro plans</Link></p>
        </section>
      )}
    </div>
  );
}
