'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';
import { PaymentHistory, PlanPicker, type BillingInfo } from './Billing';
import { AccessBanner, CouponBox, ReferralCard, type Access } from './Growth';

interface PlanInfo {
  plan: string;
  name: string;
  period_end: string | null;
  limits: { saved: number; tracked: number; connected: number; ai_credits: number; risk_checks: number; deals: number };
  usage: { saved: number; tracked: number; connected: number; ai_credits: number; risk_checks: number; deals: number };
  can_upgrade: boolean;
  billing: BillingInfo;
  access: Access | null;
}

const ROWS: { key: keyof PlanInfo['limits']; label: string }[] = [
  { key: 'saved', label: 'Saved keywords' },
  { key: 'tracked', label: 'Tracked channels' },
  { key: 'connected', label: 'Connected channels' },
  { key: 'ai_credits', label: 'AI credits this month' },
  { key: 'risk_checks', label: 'Content checks this month' },
  { key: 'deals', label: 'Brand deals tracked' },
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
      {info?.access && <AccessBanner access={info.access} />}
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
          {info.billing.past_due && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>Your last payment did not go through{info.billing.failure_reason ? ' (' + info.billing.failure_reason + ')' : ''}. Your plan stays active for a few more days while the payment is retried. Please update your payment method with your bank or card provider.</p>}
          {info.billing.cancelling && <p className="note" style={{ marginTop: 14 }}>Your subscription is set to end at the close of this period. You keep your plan until then.</p>}
          {info.billing.next_plan && <p className="note" style={{ marginTop: 14 }}>Your plan changes to {info.billing.next_plan} at the end of this period.</p>}
          {info.billing.status === 'pending' && <p className="note" style={{ marginTop: 14 }}>Waiting for your payment to be confirmed. This page updates once it is.</p>}
          {info.billing.status === 'active' && !info.billing.cancelling && <p style={{ marginTop: 18 }}><button className="btn btn-quiet" disabled={busy} onClick={cancel}>Cancel subscription</button></p>}
          {verified && info.can_upgrade && <PlanPicker current={info.plan} billing={info.billing} onChanged={load} />}
          {!verified && info.can_upgrade && <p className="note" style={{ marginTop: 18 }}>Verify your email address to upgrade.</p>}
          {verified && <ReferralCard />}
          {verified && <CouponBox onRedeemed={load} />}
          <PaymentHistory />
          <p className="note" style={{ marginTop: 24 }}>Using the browser extension? <a href="/extension">Connect it to your account</a>.</p>
          {!info.can_upgrade && info.plan === 'free' && <p className="note" style={{ marginTop: 18 }}>Paid plans are not open yet. You are on the Free plan, and you can join the waiting list on the pricing page.</p>}
        </>
      )}
    </div>
  );
}
