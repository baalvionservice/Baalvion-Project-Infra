'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { short } from '@/lib/format';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';

interface Channel {
  id: number;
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
const money = (n: number | null) => (n === null ? '—' : `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const ago = (at: string | null) => (at ? `${Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 3_600_000))} hours ago` : 'not yet');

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
      <span className="kicker">Your channels</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>My channels</h1>
      <p style={{ marginTop: 12, color: 'var(--muted)', maxWidth: 720 }}>
        Connect your own YouTube channel to see its real views, watch time and subscribers from YouTube Analytics. Revenue appears only when YouTube provides it for your channel. We ask for read-only access and never change anything on your channel. You can disconnect at any time, which also removes our access at Google and deletes your numbers here.
      </p>
      <VerifyNotice />
      {notice && <p role="status" className="alert" style={{ marginTop: 18 }}>{notice}</p>}
      {error && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>}
      {data && !data.enabled && <p className="alert warn" style={{ marginTop: 18 }}>Channel connection is not switched on yet.</p>}
      {data?.enabled && (
        <section className="card consent-box" aria-labelledby="consent-h" style={{ marginTop: 22 }}>
          <h2 id="consent-h" style={{ fontSize: 20, marginTop: 0 }}>What you are agreeing to when you connect</h2>
          <ul>
            <li><b>Read-only.</b> Google will ask you to allow two permissions: <i>see your YouTube account</i> (we use it only to identify your channel) and <i>view your channel&rsquo;s YouTube Analytics reports</i> (daily views, watch time, subscribers gained and lost). We cannot post, edit or delete anything.</li>
            <li><b>Revenue is separate and optional.</b> It is not requested now. If you want revenue shown, use &ldquo;Also show my revenue&rdquo; on a connected channel; that asks Google for one more permission.</li>
            <li><b>Refreshed daily.</b> We keep the last 28 days of those numbers in your account, updated once a day, so charts can show change.</li>
            <li><b>AI coach.</b> Only if you pick a channel when you ask the coach a question, that channel&rsquo;s last 28 days of views, watch time and subscriber change are sent to our AI provider to answer you. Revenue, your name and your email are never sent.</li>
            <li><b>You stay in control.</b> Disconnect any time below: we revoke our access at Google and delete the token and the numbers. You can also remove access in your <a href="https://myaccount.google.com/permissions" rel="noopener noreferrer" target="_blank">Google Account permissions</a>.</li>
          </ul>
          <p className="note">We do not sell this data, use it for ads or train AI models on it. Read the <Link href="/privacy#google">privacy policy</Link>. Our use of information received from Google APIs follows the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer" target="_blank">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
        </section>
      )}
      {data?.enabled && verified && (
        <p style={{ marginTop: 22 }}><button className="btn btn-primary btn-lg" onClick={() => connect()} disabled={busy === 'connect' || data.items.length >= data.limit}>{busy === 'connect' ? 'Opening Google…' : 'Connect a YouTube channel'}</button> <span className="note">{data.items.length} of {data.limit} connected</span></p>
      )}
      {data && data.items.length === 0 && data.enabled && <div className="card" style={{ marginTop: 28 }}>No channel connected yet. Connecting shows how your own channel is really doing and lets the research tools use your numbers.</div>}
      {data && data.items.map((c) => (
        <section key={c.id} className="card" style={{ marginTop: 24 }}>
          <h2 style={{ fontSize: 22, marginTop: 0 }}>{c.title}</h2>
          <div className="tiles" style={{ marginTop: 16 }}>
            <div className="tile"><small>Views (28 days)</small><b>{short(c.views)}</b></div>
            <div className="tile"><small>Watch hours</small><b>{c.watch_hours}</b></div>
            <div className="tile"><small>Subscribers (net)</small><b>{c.subs_net >= 0 ? '+' : ''}{c.subs_net}</b></div>
            <div className="tile"><small>Revenue</small><b>{money(c.revenue)}</b></div>
            <div className="tile"><small>Per 1,000 views</small><b>{money(c.rpm)}</b></div>
          </div>
          <p className="note">{c.note ?? 'Not synced yet.'} Last updated {ago(c.last_synced_at)}.</p>
          <p className="note">Permissions: channel and analytics (read-only). Revenue: <b>{c.revenue_allowed ? 'allowed' : 'not allowed'}</b>.{!c.revenue_allowed && ' Revenue stays blank unless you allow it.'}</p>
          <p style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => open(c)}>{detail?.id === c.id ? 'Hide daily views' : 'Daily views'}</button>
            <button className="btn" disabled={busy === c.id} onClick={() => act(c, 'sync')}>Refresh now</button>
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
