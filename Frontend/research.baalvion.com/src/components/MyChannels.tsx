'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';
import { ChannelOverview } from './ChannelOverview';
import { ChannelHome } from './ChannelHome';

interface Channel {
  id: number;
  youtube_channel_id?: string;
  title: string;
  views: number;
  watch_hours: number;
  subs_net: number;
  revenue: number | null;
  rpm: number | null;
  revenue_allowed: boolean;
  last_synced_at: string | null;
  note: string | null;
  days: number;
}
interface Detail extends Channel { daily: { day: string; views: number; revenue: number | null }[] }

const PROBLEMS: Record<string, string> = {
  expired: 'That connection took too long or was not started here. Please try again.',
  denied: 'Google access was not allowed, so nothing was connected.',
  no_refresh: 'Google did not give long-lasting access. Please try again and allow every permission.',
  no_analytics: 'The analytics permission was not allowed, so we cannot show your numbers. Please try again and allow it.',
  no_channel: 'That Google account has no YouTube channel.',
  limit: 'You have reached the number of channels you can connect. Disconnect one first.',
  failed: 'Something went wrong while connecting. Please try again.',
};
const ago = (at: string | null) => {
  if (!at) return 'not yet';
  const h = Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 3_600_000));
  return h < 48 ? `${h} hours ago` : `${Math.floor(h / 24)} days ago`;
};
const staleDays = (at: string | null) => (at ? Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000) : 0);

function Daily({ rows }: { rows: Detail['daily'] }) {
  if (rows.length < 2) return null;
  const w = 560; const h = 110; const pad = 8;
  const max = Math.max(...rows.map((r) => r.views), 1);
  const pts = rows.map((r, i) => `${pad + (i / (rows.length - 1)) * (w - 2 * pad)},${h - pad - (r.views / max) * (h - 2 * pad)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Daily views over ${rows.length} days, highest ${max}`} style={{ width: '100%', maxWidth: w, marginTop: 14 }}>
      <polyline points={pts} fill="none" stroke="var(--brand)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function MyChannels() {
  const router = useRouter();
  const { status, verified } = useAuth();
  const [data, setData] = useState<{ enabled: boolean; limit: number; items: Channel[] } | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<number | 'connect' | null>(null);

  const load = useCallback(async () => {
    try { setData(await authed('/api/account/channels')); } catch (err) { setError(err instanceof Error ? err.message : 'Could not load your channels.'); }
  }, []);

  useEffect(() => {
    if (status === 'out') { router.replace('/login?next=%2Fchannels'); return; }
    if (status !== 'in') return;
    const q = new URLSearchParams(window.location.search);
    if (q.get('error')) setError(PROBLEMS[q.get('error') as string] ?? PROBLEMS.failed);
    if (q.get('connected')) setNotice(q.get('revenue') === 'on' ? 'Channel connected, and revenue is now shown.' : q.get('revenue') === 'declined' ? 'Channel connected without revenue, because that permission was not allowed. Everything else works. You can add it later.' : 'Channel connected. Your numbers are below.');
    if (q.get('error') || q.get('connected')) window.history.replaceState(null, '', '/channels');
    load();
  }, [status, router, load]);

  async function connect(revenue = false) {
    setBusy('connect'); setError('');
    try { const { url } = await authed<{ url: string }>('/api/account/channels/connect', { method: 'POST', body: JSON.stringify(revenue ? { revenue: true } : {}) }); window.location.href = url; }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not start the connection.'); setBusy(null); }
  }
  async function act(c: Channel, path: string, after?: () => void) {
    setBusy(c.id); setError(''); setNotice('');
    try { await authed(`/api/account/channels/${c.id}/${path}`, { method: 'POST', body: '{}' }); after?.(); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); }
    finally { setBusy(null); }
  }
  async function open(c: Channel) {
    if (detail?.id === c.id) { setDetail(null); return; }
    try { setDetail(await authed<Detail>(`/api/account/channels/${c.id}`)); } catch { setError('Could not open that channel.'); }
  }

  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh' }}>
      <h1 className="ov-page">My channels</h1>
      <VerifyNotice />
      {notice && <p role="status" className="alert" style={{ marginTop: 18 }}>{notice}</p>}
      {error && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>}
      {data?.items.map((c) => <ChannelHome key={c.id} channel={c} revenueBusy={busy === 'connect'} onRevenue={() => connect(true)} onRefresh={load} />)}
      <h2 className="ov-private" id="report">{data && data.items.length ? 'Full report on your channel, or look up any channel' : 'Look up any channel'}</h2>
      {data && <ChannelOverview initial={data.items[0]?.youtube_channel_id} />}
      <h2 className="ov-private">{data && data.items.length ? 'Manage your connection' : 'Connect your channel'}</h2>
      <p className="muted" style={{ maxWidth: 720 }}>Only a channel&rsquo;s owner can see private numbers. We ask for read-only access, never change anything, and you can disconnect at any time.</p>
      {data && !data.enabled && <p className="alert warn" style={{ marginTop: 18 }}>Channel connection is not switched on yet.</p>}
      {data?.enabled && (
        <details className="card consent-box" aria-labelledby="consent-h" style={{ marginTop: 22 }} open={!data.items.length}>
          <summary><h2 id="consent-h" style={{ fontSize: 20, margin: 0, display: 'inline' }}>What you are agreeing to when you connect</h2></summary>
          <ul>
            <li><b>Read-only.</b> Google will ask you to allow two permissions: <i>see your YouTube account</i> (we use it only to identify your channel) and <i>view your channel&rsquo;s YouTube Analytics reports</i> (daily views, watch time, subscribers gained and lost). We cannot post, edit or delete anything.</li>
            <li><b>Revenue is separate and optional.</b> It is not requested now. If you want revenue shown, use &ldquo;Also show my revenue&rdquo; on a connected channel; that asks Google for one more permission.</li>
            <li><b>Refreshed daily.</b> We keep the last 28 days of those numbers in your account, updated once a day, so charts can show change.</li>
            <li><b>AI coach.</b> Only if you pick a channel when you ask the coach a question, that channel&rsquo;s last 28 days of views, watch time and subscriber change are sent to our AI provider to answer you. Revenue, your name and your email are never sent.</li>
            <li><b>You stay in control.</b> Disconnect any time below: we revoke our access at Google and delete the token and the numbers. You can also remove access in your <a href="https://myaccount.google.com/permissions" rel="noopener noreferrer" target="_blank">Google Account permissions</a>.</li>
          </ul>
          <p className="note">We do not sell this data, use it for ads or train AI models on it. Read the <Link href="/privacy#google">privacy policy</Link>. Our use of information received from Google APIs follows the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer" target="_blank">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
        </details>
      )}
      {data?.enabled && verified && (
        <p style={{ marginTop: 22 }}><button className="btn btn-primary btn-lg" onClick={() => connect()} disabled={busy === 'connect' || data.items.length >= data.limit}>{busy === 'connect' ? 'Opening Google…' : 'Connect a YouTube channel'}</button> <span className="note">{data.items.length} of {data.limit} connected</span></p>
      )}
      {data && data.items.length === 0 && data.enabled && (
        <div className="card" style={{ marginTop: 28 }}>
          <h3 style={{ marginTop: 0 }}>What you will see within a minute of connecting</h3>
          <ul>
            <li>Your last 28 days of views, watch hours and subscribers, and whether you are going up or down.</li>
            <li>How your newest video is doing against your usual.</li>
            <li>Your real earnings and RPM, if you allow it.</li>
            <li>Channels in your topic that you can follow and compare against.</li>
            <li>The next three things worth doing for your channel.</li>
          </ul>
        </div>
      )}
      {data && data.items.map((c) => (
        <section key={c.id} className="card" style={{ marginTop: 24 }}>
          <h2 style={{ fontSize: 22, marginTop: 0 }}>{c.title}</h2>
          <p className="note">{c.last_synced_at ? `${c.note ? `${c.note} ` : ''}Last updated ${ago(c.last_synced_at)}.` : `${c.note ?? 'Not synced yet.'} Reading your numbers from YouTube now.`}</p>
          {staleDays(c.last_synced_at) >= 3 && (
            <p className="alert warn" role="status">These numbers have not updated for {staleDays(c.last_synced_at)} days. Press Refresh now. If they still do not update, Google may have ended our access: press Reconnect and allow it again.</p>
          )}
          <p className="note">Permissions: channel and analytics (read-only). Revenue: <b>{c.revenue_allowed ? 'allowed' : 'not allowed'}</b>.{!c.revenue_allowed && ' Revenue stays blank unless you allow it.'}</p>
          <p style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => open(c)}>{detail?.id === c.id ? 'Hide daily views' : 'Daily views'}</button>
            <button className="btn" disabled={busy === c.id} onClick={() => act(c, 'sync')}>Refresh now</button>
            {staleDays(c.last_synced_at) >= 3 && <button className="btn btn-primary" disabled={busy === 'connect'} onClick={() => connect()}>Reconnect</button>}
            {!c.revenue_allowed && <button className="btn" disabled={busy === 'connect'} onClick={() => connect(true)}>Also show my revenue</button>}
            <button className="btn btn-quiet" disabled={busy === c.id} onClick={() => { if (window.confirm(`Disconnect ${c.title}? This removes our access at Google and deletes the numbers saved here.`)) act(c, 'disconnect', () => setDetail(null)); }}>Disconnect</button>
          </p>
          {detail?.id === c.id && <Daily rows={detail.daily} />}
        </section>
      ))}
      <p className="note" style={{ marginTop: 40 }}>See <Link href="/privacy">how we use what Google shares</Link>. We only read, and use it only to show you your own numbers.</p>
    </div>
  );
}
