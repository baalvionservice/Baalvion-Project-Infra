'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { authed } from '@/lib/auth';
import { money, short } from '@/lib/format';
import { useAuth } from './Auth';
import { LineChart, MultiChart, Sparkline, Stack, type Point } from './Charts';
import { FeedbackDialog, ShareDialog } from './Dialogs';
import { Fresh } from './Fresh';
import { AccessBanner, ReferralCard, type Access } from './Growth';
import { useI18n } from './I18n';
import { VerifyNotice } from './VerifyNotice';

/* Everything here is read from the signed-in person's own account. A section with nothing to show says what to do next; nothing is invented.
   We do not show search volumes or other people's traffic: we do not have them. */

interface PlanInfo {
  plan: string; name: string; period_end: string | null; access: Access | null; can_upgrade: boolean;
  limits: Record<'saved' | 'tracked' | 'connected' | 'ai_credits' | 'risk_checks' | 'deals', number>;
  usage: Record<'saved' | 'tracked' | 'connected' | 'ai_credits' | 'risk_checks' | 'deals', number>;
  billing: { status: string; cancelling: boolean; past_due: boolean; failure_reason: string | null; next_plan: string | null; interval: string | null; currency: string | null; amount_minor: number | null };
}
interface Kw { id: number; q: string; region: string; language: string; score: number | null; previous: number | null; small_wins: number | null; median_views: number | null; checked_at: string | null; history: number[] }
interface Dash {
  range: number;
  retention_days?: number;
  filters: { region: string | null; channel: number | null; regions: { code: string; count: number }[] };
  keywords: { total: number; average: number | null; average_change: number | null; small_wins: number; trend: Point[]; items: Kw[] };
  channels: { connected: number; list: { id: number; title: string; last_synced_at: string | null }[]; synced_days: number; watch: { series: Point[] }; tracked: number; views: { total: number; change: number | null; series: Point[] }; subs: { total: number; change: number | null; series: Point[] }; watch_hours: number };
  ai: { credits_month: number; by_feature: Record<string, number>; per_day: Point[] };
  deals: { total: number; pipeline: Record<string, { count: number; by_currency: Record<string, number> }>; due_soon: number };
  content: { by_status: Record<string, number>; total: number; overdue: number };
  activity: { at: string; kind: string; text: string; detail: string | null; href: string }[];
  insights: { tone: 'good' | 'warn' | 'info'; text: string; href: string }[];
}
interface ProfileBrief { onboarded: boolean; channel_name: string | null }
interface Rival { id: number; title: string; handle: string | null; subs: number | null; views_30d?: number; uploads_30d?: number; typical_views?: number | null; subs_gained?: number | null; checked_at: string | null }
interface Reminder { item_id: number; workspace_id: number; title: string; kind: string; date: string; state: 'overdue' | 'today' | 'soon' }
interface Report { id: number }
interface Workspace { id: number; name: string; items: number }

/** Loads one thing; a failure in one section never blanks the others. */
function useData<T>(path: string, enabled: boolean) {
  const [state, setState] = useState<{ data: T | null; error: boolean; path: string }>({ data: null, error: false, path });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    authed<T>(path).then((data) => alive && setState({ data, error: false, path }), () => alive && setState({ data: null, error: true, path }));
    return () => { alive = false; };
  }, [path, enabled]);
  return { data: state.path === path ? state.data : null, error: state.path === path && state.error };
}

const dayText = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const ago = (iso: string | null) => {
  if (!iso) return 'not yet';
  const h = Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000);
  return h < 1 ? 'just now' : h < 36 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
};
const regionName = (code: string) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code; } catch { return code; } };
const DEAL_ORDER = ['lead', 'negotiating', 'agreed', 'delivered', 'invoiced', 'paid', 'lost'];
const CONTENT_ORDER: [string, string][] = [['idea', 'Idea'], ['scripting', 'Scripting'], ['production', 'Production'], ['review', 'Review'], ['scheduled', 'Scheduled'], ['published', 'Published']];
const TONES = ['t1', 't2', 't3', 't4', 't5', 't6'];

function Card({ title, action, children, span }: { title: string; action?: { href: string; label: string }; children: ReactNode; span?: 2 | 3 }) {
  return (
    <section className={`dcard${span ? ` span${span}` : ''}`} aria-label={title}>
      <header><h2>{title}</h2>{action && <Link href={action.href}>{action.label} →</Link>}</header>
      {children}
    </section>
  );
}
const Skel = ({ h = 90 }: { h?: number }) => <div className="skeleton" style={{ height: h }} />;
const Empty = ({ text, href, cta }: { text: string; href: string; cta: string }) => (
  <div className="dempty"><p>{text}</p><Link href={href} className="btn">{cta}</Link></div>
);

function Delta({ value, suffix = '%' }: { value: number | null; suffix?: string }) {
  if (value == null) return <span className="delta flat">no change data</span>;
  if (value === 0) return <span className="delta flat">no change</span>;
  return <span className={`delta ${value > 0 ? 'up' : 'down'}`}>{value > 0 ? '▲' : '▼'} {Math.abs(value)}{suffix}</span>;
}

function Kpi({ label, value, sub, href }: { label: string; value: ReactNode; sub: ReactNode; href: string }) {
  return (
    <Link href={href} className="kpi">
      <span className="kpi-label">{label}</span>
      <b className="kpi-value">{value}</b>
      <span className="kpi-sub">{sub}</span>
    </Link>
  );
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const tone = limit > 0 && used >= limit ? 'bad' : pct >= 80 ? 'warn' : '';
  return (
    <div className="meter">
      <div><span>{label}</span><b>{used.toLocaleString('en-US')} / {limit.toLocaleString('en-US')}</b></div>
      <div className={`bar ${tone}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)}><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

type SortKey = 'score' | 'change' | 'wins' | 'checked' | 'q';

function KeywordTable({ items }: { items: Kw[] }) {
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'score', dir: -1 });
  const rows = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const val = (k: Kw): number | string => sort.key === 'q' ? k.q.toLowerCase() : sort.key === 'score' ? k.score ?? -1 : sort.key === 'wins' ? k.small_wins ?? -1
      : sort.key === 'checked' ? (k.checked_at ? new Date(k.checked_at).getTime() : 0) : k.score != null && k.previous != null ? k.score - k.previous : -999;
    return items.filter((k) => !f || k.q.toLowerCase().includes(f)).sort((a, b) => { const x = val(a); const y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
  }, [items, filter, sort]);
  const th = (key: SortKey, label: string, num?: boolean) => (
    <th scope="col" className={num ? 'num' : ''} aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'q' ? 1 : -1 }))}>{label}{sort.key === key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}</button>
    </th>
  );
  return (
    <>
      <div className="ktools">
        <label className="sr" htmlFor="kf">Filter your keywords</label>
        <input id="kf" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Filter ${items.length} keyword${items.length === 1 ? '' : 's'}`} />
        <span className="muted">{rows.length} shown</span>
      </div>
      <div className="twrap">
        <table className="ktable">
          <thead><tr>{th('q', 'Keyword')}{th('score', 'Opportunity', true)}{th('change', 'Change', true)}<th scope="col">Trend</th>{th('wins', 'Small wins', true)}<th scope="col" className="num">Typical views</th>{th('checked', 'Checked', true)}<th scope="col"><span className="sr">Actions</span></th></tr></thead>
          <tbody>
            {rows.map((k) => {
              const change = k.score != null && k.previous != null ? k.score - k.previous : null;
              const go = `/explore?${new URLSearchParams({ q: k.q, country: k.region })}`;
              return (
                <tr key={k.id}>
                  <th scope="row"><Link href={go}>{k.q}</Link><small>{k.region} · {k.language}</small></th>
                  <td className="num">{k.score != null ? <span className={`score ${k.score >= 66 ? 'hi' : k.score >= 40 ? 'mid' : 'lo'}`}>{k.score}</span> : '—'}</td>
                  <td className="num">{change == null ? '—' : <Delta value={change} suffix="" />}</td>
                  <td><Sparkline values={k.history} tone={change != null && change < 0 ? 'bad' : 'good'} /></td>
                  <td className="num">{k.small_wins ?? '—'}</td>
                  <td className="num">{k.median_views != null ? short(k.median_views) : '—'}</td>
                  <td className="num">{ago(k.checked_at)}</td>
                  <td className="num"><Link href={go} className="btn btn-sm">Re-check</Link></td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={8} className="muted">No keyword matches “{filter}”.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

const TOOLS = [
  { href: '/explore', icon: '⌕', name: 'Keyword explorer', text: 'See what small channels win with.' },
  { href: '/protect', icon: '⛨', name: 'Content check', text: 'Catch policy risks before you publish.' },
  { href: '/workspace', icon: '▤', name: 'Content planner', text: 'Ideas to published, with your team.' },
  { href: '/ai', icon: '✦', name: 'AI help', text: 'Titles, hooks and outlines.' },
  { href: '/business', icon: '₹', name: 'Brand deals', text: 'Deals, invoices and your media kit.' },
  { href: '/channels', icon: '▶', name: 'Channel analytics', text: 'Your real YouTube numbers.' },
];

export function Dashboard() {
  const router = useRouter();
  const { status, email, verified } = useAuth();
  const { t: tr } = useI18n();
  const on = status === 'in';
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const [region, setRegion] = useState('');
  const [channel, setChannel] = useState('');
  const [tick, setTick] = useState(0);
  const [dialog, setDialog] = useState<'share' | 'feedback' | null>(null);
  const [metrics, setMetrics] = useState<string[]>(['views', 'subs']);
  useEffect(() => { if (status === 'out') router.replace('/login?next=%2Fdashboard'); }, [status, router]);

  const profile = useData<ProfileBrief>('/api/account/profile', on);
  useEffect(() => { if (profile.data && !profile.data.onboarded) router.replace('/welcome'); }, [profile.data, router]);
  const dash = useData<Dash>(`/api/account/dashboard?days=${range}${region ? `&region=${region}` : ''}${channel ? `&channel=${channel}` : ''}&t=${tick}`, on);
  // While a connected channel has no synced days yet, look again every 15 seconds so the page fills itself in.
  const waiting = !!dash.data && dash.data.channels.connected > 0 && dash.data.channels.synced_days === 0;
  useEffect(() => { if (!waiting) return; const t = setInterval(() => setTick((n) => n + 1), 15_000); return () => clearInterval(t); }, [waiting]);
  const plan = useData<PlanInfo>('/api/account/plan', on);
  const rivals = useData<{ items: Rival[]; limit: number }>('/api/account/tracked', on);
  const reminders = useData<{ items: Reminder[] }>('/api/account/planner/reminders', on);
  const reports = useData<Report[]>('/api/account/risk/reports', on);
  const spaces = useData<Workspace[] | { items: Workspace[] }>('/api/account/workspaces', on);
  const browsers = useData<unknown[]>('/api/account/extension/devices', on);

  if (!on) return <div className="dash"><Skel h={160} /></div>;

  const d = dash.data; const p = plan.data;
  const name = (email ?? '').split('@')[0] || 'there';
  const hour = new Date().getHours();
  const hello = hour < 12 ? tr('dash.morning') : hour < 18 ? tr('dash.afternoon') : tr('dash.evening');
  const nearLimit = p ? (Object.keys(p.limits) as (keyof PlanInfo['limits'])[]).some((k) => p.limits[k] > 0 && p.usage[k] / p.limits[k] >= 0.8) : false;
  const wsList = Array.isArray(spaces.data) ? spaces.data : spaces.data?.items ?? [];
  const connected = d?.channels.connected ?? 0;

  const steps = [
    { done: verified, label: 'Verify your email', text: 'Needed to save keywords, run checks and use the extension.', href: '/account', loaded: true },
    { done: (d?.keywords.total ?? 0) > 0, label: 'Check a keyword and save it', text: 'Get a score for how open a topic is to small channels, then watch it over time.', href: '/explore', loaded: !!d },
    { done: (p?.usage.tracked ?? 0) > 0, label: 'Track a competitor channel', text: 'Compare subscribers, uploads and views against channels in your niche.', href: '/account', loaded: !!p },
    { done: connected > 0, label: 'Connect your own channel', text: 'Chart your real views, subscribers and watch time from YouTube Analytics. Read-only.', href: '/channels', loaded: !!d },
    { done: (reports.data?.length ?? 0) > 0, label: 'Run a content check before you publish', text: 'Catch policy and copyright risks in a title, description or script.', href: '/protect', loaded: !!reports.data },
    { done: wsList.some((w) => w.items > 0), label: 'Plan a video in your workspace', text: 'Move an idea to published with a checklist, due dates and approvals.', href: '/workspace', loaded: !!spaces.data },
    { done: (browsers.data?.length ?? 0) > 0, label: 'Connect the browser extension', text: 'See opportunity scores on YouTube itself while you browse.', href: '/extension', loaded: !!browsers.data },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const allLoaded = steps.every((s) => s.loaded);
  const setupDone = allLoaded && doneCount >= steps.length;
  const pipeline = d ? DEAL_ORDER.filter((s) => d.deals.pipeline[s]) : [];
  const due = (reminders.data?.items ?? []).slice(0, 4);
  const nextStep = steps.find((s) => !s.done);
  const todo = steps.filter((s) => !s.done);
  const rows = [...(rivals.data?.items ?? [])].sort((a, b) => (b.views_30d ?? 0) - (a.views_30d ?? 0));

  return (
    <div className="dash">
      <header className="dhero">
        <div>
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true"> › </span><span>{tr('dash.title')}</span></nav>
          <h1>{tr('dash.title')}{d && d.channels.list.length > 0 ? <>: <select className="h1-pick" aria-label="Channel" value={channel} onChange={(e) => setChannel(e.target.value)}><option value="">{tr('dash.allChannels')}</option>{d.channels.list.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></> : null}</h1>
          <p className="muted">{hello}, {name} · {profile.data?.channel_name ? <>{profile.data.channel_name} · </> : null}{p ? <>{p.name}{p.access ? ' · free access' : ''}</> : null}{d?.retention_days != null && d.retention_days < 90 ? <> · Charts cover the last {d.retention_days} days: YouTube’s rules limit how long its data can be stored.</> : null}</p>
        </div>
        <div className="dhero-actions">
          {d && connected === 0 && <Link href="/channels" className="btn btn-primary">▶ {tr('dash.connect')}</Link>}
          <div className="seg" role="group" aria-label={tr('dash.range')}>
            {([7, 30, 90] as const).filter((r) => r <= Math.max(30, d?.retention_days ?? 90)).map((r) => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{tr('dash.days', { n: r })}</button>)}
          </div>
          <button className="btn" onClick={() => setDialog('share')}>{tr('dash.share')}</button>
          <button className="btn btn-quiet" onClick={() => setDialog('feedback')}>{tr('dash.feedback')}</button>
        </div>
      </header>
      {d && d.filters.regions.length > 0 && (
        <div className="regions" role="group" aria-label="Region">
          <button aria-pressed={region === ''} onClick={() => setRegion('')}>Worldwide</button>
          {d.filters.regions.slice(0, 4).map((r) => <button key={r.code} aria-pressed={region === r.code} onClick={() => setRegion(r.code)}>{regionName(r.code)} <small>{r.count}</small></button>)}
          {d.filters.regions.length > 4 && (
            <select aria-label="More regions" value={d.filters.regions.slice(4).some((r) => r.code === region) ? region : ''} onChange={(e) => e.target.value && setRegion(e.target.value)}>
              <option value="">More…</option>{d.filters.regions.slice(4).map((r) => <option key={r.code} value={r.code}>{regionName(r.code)} ({r.count})</option>)}
            </select>
          )}
          <span className="muted">Filters your keywords and their trend</span>
        </div>
      )}

      <VerifyNotice />
      {p?.billing.past_due && <p role="alert" className="alert bad">Your last payment did not go through{p.billing.failure_reason ? ` (${p.billing.failure_reason})` : ''}. Your plan stays active for a few more days while it is retried. <Link href="/plan">Review billing</Link></p>}
      {p?.access && <AccessBanner access={p.access} />}
      {p && !p.access && p.billing.cancelling && <p className="alert">Your subscription ends at the close of this period{p.period_end ? ` (${dayText(p.period_end)})` : ''}. <Link href="/plan">Manage</Link></p>}
      {dash.error && <p role="alert" className="alert bad">We could not load your dashboard numbers. Refresh to try again.</p>}

      {waiting && d && (
        <section className="prep" aria-live="polite" aria-label="Preparing your dashboard">
          <h2>{tr('dash.preparing')}</h2>
          <p>Your channel is connected and the first numbers are on their way from YouTube. This page checks again every 15 seconds and fills itself in; nothing to do. Want it now? Open <Link href="/channels">My channels</Link> and sync.</p>
          <div className="bar" role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={4} aria-valuenow={2 + (profile.data?.onboarded ? 1 : 0) + (d.keywords.total > 0 ? 1 : 0) - 1}><i style={{ width: `${(((profile.data?.onboarded ? 1 : 0) + 1 + (d.keywords.total > 0 ? 1 : 0)) / 4) * 100}%` }} /></div>
          <ul className="steps">
            <li className={profile.data?.onboarded ? 'done' : ''}><span aria-hidden="true">{profile.data?.onboarded ? '✓' : '○'}</span>Profile saved</li>
            <li className="done"><span aria-hidden="true">✓</span>Channel connected</li>
            <li><span aria-hidden="true">…</span>First sync from YouTube Analytics (waiting)</li>
            <li className={d.keywords.total > 0 ? 'done' : ''}><span aria-hidden="true">{d.keywords.total > 0 ? '✓' : '○'}</span>Keywords scored{d.keywords.total === 0 ? ' (save a keyword to start)' : ''}</li>
          </ul>
        </section>
      )}

      <div className="kpis">
        {!d ? Array.from({ length: 5 }, (_, i) => <Skel key={i} h={104} />) : (
          <>
            <Kpi label="Saved keywords" href="/account" value={d.keywords.total} sub={p ? `of ${p.limits.saved.toLocaleString('en-US')} on your plan` : ' '} />
            <Kpi label="Avg. opportunity" href="/account" value={d.keywords.average ?? '—'} sub={d.keywords.average != null ? <><Delta value={d.keywords.average_change} suffix=" pts" /> <span>since last check</span></> : 'save a keyword first'} />
            <Kpi label="Small-channel wins" href="/explore" value={d.keywords.small_wins} sub="across your saved keywords" />
            <Kpi label={`Channel views · ${range}d`} href="/channels" value={connected ? short(d.channels.views.total) : '—'} sub={connected ? <Delta value={d.channels.views.change} /> : 'connect a channel'} />
            <Kpi label="AI credits used" href="/ai" value={d.ai.credits_month} sub={p ? `of ${p.limits.ai_credits.toLocaleString('en-US')} this month` : 'this month'} />
          </>
        )}
      </div>

      <div className="dgrid">
        <Card title="Opportunity score over time" span={2} action={{ href: '/account', label: 'Saved keywords' }}>
          {!d ? <Skel h={220} /> : <LineChart bridge zero={false} data={d.keywords.trend} label={`Average opportunity score of your keyword checks, last ${range} days`} empty="No keyword checks in this period. Check and save a keyword and its score is charted here each time you re-check." />}
        </Card>

        <Card title="Insights">
          {!d ? <Skel h={160} /> : d.insights.length === 0 ? <p className="note">Nothing needs your attention. Insights appear here when a keyword moves, a video is overdue or a deal is due.</p> : (
            <ul className="insights">{d.insights.map((i, n) => <li key={n} className={i.tone}><Link href={i.href}>{i.text}</Link></li>)}</ul>
          )}
        </Card>

        <Card title={`Channel performance · last ${range} days`} span={2} action={{ href: '/channels', label: 'My channels' }}>
          {!d ? <Skel h={220} /> : connected === 0
            ? <Empty text="Connect your channel to chart your real views and subscribers from YouTube Analytics. We only ask for read access." href="/channels" cta="Connect a channel" />
            : (
              <>
                <div className="toggles" role="group" aria-label="Metrics">
                  {[['views', 'Views'], ['subs', 'Net subscribers'], ['watch', 'Watch hours']].map(([k, l]) => (
                    <label key={k}><input type="checkbox" checked={metrics.includes(k)} onChange={() => setMetrics((m) => (m.includes(k) ? (m.length > 1 ? m.filter((x) => x !== k) : m) : [...m, k]))} />{l}</label>
                  ))}
                </div>
                <MultiChart label={`Channel metrics, last ${range} days`} empty="Gathering your channel data. Your first sync usually lands within a few minutes; open My channels to sync now."
                  series={[{ key: 'views', label: 'Views', color: '#5b3df5', data: d.channels.views.series }, { key: 'subs', label: 'Net subscribers', color: '#0b7a54', data: d.channels.subs.series }, { key: 'watch', label: 'Watch hours', color: '#2a7fd9', data: d.channels.watch.series }].filter((x) => metrics.includes(x.key))} />
              </>
            )}
        </Card>

        <Card title="Subscribers">
          {!d ? <Skel h={160} /> : connected === 0 ? <p className="note">Appears once a channel is connected.</p> : (
            <div className="bigstat"><b>{d.channels.subs.total >= 0 ? '+' : ''}{d.channels.subs.total.toLocaleString('en-US')}</b><span>net in {range} days</span><Delta value={d.channels.subs.change} /><span className="muted">{d.channels.watch_hours.toLocaleString('en-US')} watch hours</span></div>
          )}
        </Card>

        <Card title="Your keywords" span={3} action={{ href: '/explore', label: 'Check a new keyword' }}>
          {!d ? <Skel h={200} /> : d.keywords.items.length === 0
            ? <Empty text="Check a keyword and save it. You get its opportunity score, how many small channels win with it, and a trend every time you re-check." href="/explore" cta="Check a keyword" />
            : <KeywordTable items={d.keywords.items} />}
        </Card>

        <Card title="Competitors" span={3} action={{ href: '/account', label: rows.length ? 'Manage' : 'Add competitors' }}>
          {!rivals.data ? (rivals.error ? <p className="note">Could not load your tracked channels.</p> : <Skel h={140} />) : (
            <div className="twrap">
              <table className="ktable">
                <thead><tr><th scope="col">Channel</th><th scope="col" className="num">Subscribers</th><th scope="col" className="num">Views · 30 days</th><th scope="col" className="num">Uploads · 30 days</th><th scope="col" className="num">Typical video</th><th scope="col" className="num">Subs gained</th></tr></thead>
                <tbody>
                  <tr className="you">
                    <th scope="row">{profile.data?.channel_name ?? 'Your channel'} <span className="tag">You</span><small>{connected ? 'from YouTube Analytics' : 'connect a channel to compare'}</small></th>
                    <td className="num">—</td>
                    <td className="num">{d && connected ? short(d.channels.views.total) : '—'}{d && connected ? <small> {range}d</small> : null}</td>
                    <td className="num">—</td><td className="num">—</td>
                    <td className="num">{d && connected ? (d.channels.subs.total >= 0 ? '+' : '') + d.channels.subs.total : '—'}</td>
                  </tr>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <th scope="row"><Link href="/account">{r.title}</Link><small>{r.handle ?? ''}</small><Fresh at={r.checked_at} label="Public numbers from" /></th>
                      <td className="num">{r.subs != null ? short(r.subs) : '—'}</td>
                      <td className="num">{r.views_30d != null ? short(r.views_30d) : 'checking…'}</td>
                      <td className="num">{r.uploads_30d ?? '—'}</td>
                      <td className="num">{r.typical_views != null ? short(r.typical_views) : '—'}</td>
                      <td className="num">{r.subs_gained != null ? `${r.subs_gained >= 0 ? '+' : ''}${r.subs_gained}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && (
                <div className="dempty center"><b>Add competitors to unlock insights</b><p>Track channels in your niche and compare their growth with yours. Public numbers only.</p><Link href="/account" className="btn">＋ Add competitors</Link></div>
              )}
              {rows.length > 0 && <p className="note">Public YouTube numbers. “Views · 30 days” is what the channel gained between our checks, or its last 30 days of uploads when we have only one check.</p>}
            </div>
          )}
        </Card>

        {todo.length > 0 && allLoaded && (
          <section className="dcard span3" aria-label="Improvements">
            <header><h2>Improvements · {steps.length - todo.length} of {steps.length} set up</h2></header>
            <div className="tools">
              {todo.slice(0, 6).map((s) => (
                <div key={s.label} className="tool setup"><b>{s.label}</b><small>{s.text}</small><Link href={s.href} className="btn btn-sm">Set up</Link></div>
              ))}
            </div>
          </section>
        )}

        <Card title="Recent activity" span={2}>
          {!d ? <Skel h={180} /> : d.activity.length === 0 ? <p className="note">Your checks, content and deals show up here as you use the tools.</p> : (
            <ul className="feed">
              {d.activity.map((a, i) => (
                <li key={i}><span className={`dot ${a.kind}`} aria-hidden="true" /><Link href={a.href}>{a.text}</Link>{a.detail && <small>{a.detail}</small>}<time dateTime={a.at}>{ago(a.at)}</time></li>
              ))}
            </ul>
          )}
        </Card>

        {setupDone ? (
          <Card title="Coming up" action={{ href: '/workspace', label: 'Workspace' }}>
            {!reminders.data ? <Skel /> : due.length === 0 ? <p className="note">Nothing is due in the next three days.</p> : (
              <ul className="rows">{due.map((r, i) => <li key={`${r.item_id}-${i}`}><Link href="/workspace">{r.title}</Link><small>{r.kind}</small><b className={r.state === 'overdue' ? 'down' : ''}>{r.state === 'overdue' ? 'Overdue' : r.state === 'today' ? 'Today' : dayText(r.date)}</b></li>)}</ul>
            )}
          </Card>
        ) : (
          <Card title={`Getting started · ${doneCount} of ${steps.length}`}>
            {!allLoaded ? <Skel /> : (
              <>
                <div className="bar" role="progressbar" aria-label="Getting started" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount}><i style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>
                {nextStep && <p className="note">Next: <Link href={nextStep.href}>{nextStep.label}</Link></p>}
              </>
            )}
          </Card>
        )}

        <Card title="Content pipeline" action={{ href: '/workspace', label: 'Workspace' }}>
          {!d ? <Skel /> : d.content.total === 0 ? <Empty text="Plan a video from idea to published and its stage is counted here." href="/workspace" cta="Plan a video" /> : (
            <>
              <Stack parts={CONTENT_ORDER.map(([k, label], i) => ({ label, value: d.content.by_status[k] ?? 0, tone: TONES[i] }))} />
              {d.content.overdue > 0 && <p className="note down">{d.content.overdue} past due date</p>}
            </>
          )}
          {!setupDone && due.length > 0 && (
            <ul className="rows">{due.slice(0, 3).map((r, i) => <li key={`${r.item_id}-${i}`}><Link href="/workspace">{r.title}</Link><small>{r.kind}</small><b className={r.state === 'overdue' ? 'down' : ''}>{r.state === 'overdue' ? 'Overdue' : r.state === 'today' ? 'Today' : dayText(r.date)}</b></li>)}</ul>
          )}
        </Card>

        <Card title="Brand deals" action={{ href: '/business', label: 'Business' }}>
          {!d ? <Skel /> : d.deals.total === 0 ? <Empty text="Log brand deals to follow them from lead to paid." href="/business" cta="Log a deal" /> : (
            <ul className="rows">
              {pipeline.map((s) => (
                <li key={s}><span className="cap">{s}</span><small>{d.deals.pipeline[s].count} deal{d.deals.pipeline[s].count === 1 ? '' : 's'}</small>
                  <b>{Object.entries(d.deals.pipeline[s].by_currency).map(([c, v]) => money(v, c)).join(' + ') || '—'}</b></li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Your usage" action={{ href: '/plan', label: nearLimit && p?.can_upgrade ? 'Upgrade' : 'Plan & billing' }}>
          {!p ? (plan.error ? <p className="note">Could not load your plan.</p> : <Skel />) : (
            <div className="meters one">
              <Meter label="Saved keywords" used={p.usage.saved} limit={p.limits.saved} />
              <Meter label="Tracked channels" used={p.usage.tracked} limit={p.limits.tracked} />
              <Meter label="AI credits this month" used={p.usage.ai_credits} limit={p.limits.ai_credits} />
              <Meter label="Content checks this month" used={p.usage.risk_checks} limit={p.limits.risk_checks} />
            </div>
          )}
          {p && p.billing.status === 'active' && p.billing.amount_minor && p.billing.currency && (
            <p className="note">{money(p.billing.amount_minor, p.billing.currency)} per {p.billing.interval}{p.period_end ? ` · renews ${dayText(p.period_end)}` : ''}</p>
          )}
        </Card>

        <Card title="Toolkit" span={3}>
          <div className="tools">
            {TOOLS.map((t) => <Link key={t.href} href={t.href} className="tool"><span aria-hidden="true">{t.icon}</span><b>{t.name}</b><small>{t.text}</small></Link>)}
          </div>
        </Card>

        <div className="dcard span3"><ReferralCard /></div>
      </div>
      {dialog === 'share' && <ShareDialog onClose={() => setDialog(null)} />}
      {dialog === 'feedback' && <FeedbackDialog page="/dashboard" onClose={() => setDialog(null)} />}
    </div>
  );
}
