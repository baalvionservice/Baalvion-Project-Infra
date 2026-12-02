'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';

interface PlanInfo {
  plan: 'free' | 'creator' | 'agency';
  name: string;
  period_end: string | null;
  limits: { saved: number; tracked: number; connected: number; ai_credits: number };
  usage: { saved: number; tracked: number; connected: number; ai_credits: number };
  can_upgrade: boolean;
}

const ROWS: { key: keyof PlanInfo['limits']; label: string }[] = [
  { key: 'saved', label: 'Saved keywords' },
  { key: 'tracked', label: 'Tracked channels' },
  { key: 'connected', label: 'Connected channels' },
  { key: 'ai_credits', label: 'AI credits this month' },
];

export function Plan() {
  const router = useRouter();
  const { status, verified } = useAuth();
  const [info, setInfo] = useState<PlanInfo | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setInfo(await authed('/api/account/plan')); } catch (err) { setError(err instanceof Error ? err.message : 'Could not load your plan.'); }
  }, []);

  useEffect(() => {
    if (status === 'out') { router.replace('/login?next=%2Fplan'); return; }
    if (status === 'in') load();
  }, [status, router, load]);

  async function upgrade(plan: 'creator' | 'agency') {
    setBusy(true); setError('');
    try { const { url } = await authed<{ url: string }>('/api/account/billing/checkout', { method: 'POST', body: JSON.stringify({ plan }) }); window.location.href = url; }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not start the payment.'); setBusy(false); }
  }
  async function cancel() {
    if (!window.confirm('Cancel your subscription? You keep your plan until the end of the period you already paid for.')) return;
    setBusy(true); setError('');
    try { await authed('/api/account/billing/cancel', { method: 'POST', body: '{}' }); setNotice('Your subscription will end at the close of the current period.'); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not cancel.'); }
    finally { setBusy(false); }
  }

  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh' }}>
      <span className="kicker">Your plan</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>{info ? `${info.name} plan` : 'My plan'}</h1>
      <VerifyNotice />
      {notice && <p role="status" className="alert" style={{ marginTop: 18 }}>{notice}</p>}
      {error && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>}
      {info && (
        <>
          <div className="tiles" style={{ marginTop: 24 }}>
            {ROWS.map((r) => (
              <div key={r.key} className="tile"><small>{r.label}</small><b>{info.usage[r.key]} / {info.limits[r.key]}</b></div>
            ))}
          </div>
          {info.period_end && <p className="note" style={{ marginTop: 14 }}>Current period ends on {new Date(info.period_end).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>}
          <p style={{ marginTop: 24, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {info.can_upgrade && verified && info.plan !== 'creator' && info.plan !== 'agency' && <button className="btn btn-primary" disabled={busy} onClick={() => upgrade('creator')}>Upgrade to Creator</button>}
            {info.can_upgrade && verified && info.plan !== 'agency' && <button className="btn" disabled={busy} onClick={() => upgrade('agency')}>{info.plan === 'creator' ? 'Upgrade to Agency' : 'Choose Agency'}</button>}
            {info.plan !== 'free' && <button className="btn btn-quiet" disabled={busy} onClick={cancel}>Cancel subscription</button>}
          </p>
          {!info.can_upgrade && info.plan === 'free' && <p className="note" style={{ marginTop: 18 }}>Paid plans are not open yet. You are on the Free plan, and you can join the waiting list on the pricing page.</p>}
        </>
      )}
    </div>
  );
}
