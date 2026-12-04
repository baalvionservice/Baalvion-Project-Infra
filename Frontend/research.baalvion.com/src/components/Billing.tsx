'use client';

import { useEffect, useMemo, useState } from 'react';
import { authed } from '@/lib/auth';
import { offers, type Offer, type Offers } from '@/lib/api';
import { money } from '@/lib/format';
import { useI18n } from './I18n';

export interface BillingInfo {
  status: 'none' | 'pending' | 'active' | 'past_due';
  interval: 'month' | 'year' | null;
  currency: string | null;
  amount_minor: number | null;
  cancelling: boolean;
  past_due: boolean;
  failure_reason: string | null;
  next_plan: string | null;
}

const LIMIT_LINES: [keyof Offer['limits'], string][] = [
  ['saved', 'saved keywords'], ['tracked', 'tracked channels'], ['aiCredits', 'AI credits a month'], ['riskChecks', 'content checks a month'], ['workspaces', 'workspaces'], ['businessDeals', 'brand deals tracked'],
];

/** Plans with real prices, in the buyer's choice of billing period and currency. Prices come from the service; nothing is hard-coded here. */
export function PlanPicker({ current, billing, onChanged }: { current: string; billing: BillingInfo; onChanged: () => void }) {
  const [data, setData] = useState<Offers | null>(null);
  const [interval, setIntervalChoice] = useState<'month' | 'year'>(billing.interval ?? 'month');
  const { currency: preferred, closed } = useI18n();
  const [currency, setCurrency] = useState(billing.currency ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const subscribed = billing.status === 'active';
  const rank = useMemo(() => Object.fromEntries((data?.plans ?? []).map((p) => [p.id, p.rank])) as Record<string, number>, [data]);

  useEffect(() => { offers().then(setData).catch(() => setData({ plans: [], payments_on: false })); }, []);

  const currencies = useMemo(() => {
    const all = new Set<string>();
    for (const p of data?.plans ?? []) for (const x of p.prices) if (x.buyable && x.interval === interval && !closed.includes(x.currency)) all.add(x.currency);
    return [...all].sort();
  }, [data, interval, closed]);
  const chosen = subscribed && billing.currency ? billing.currency : currencies.includes(currency) ? currency : currencies.includes(preferred) ? preferred : currencies[0] ?? '';
  const periods = useMemo(() => new Set((data?.plans ?? []).flatMap((p) => p.prices.filter((x) => x.buyable).map((x) => x.interval))), [data]);

  if (!data) return <div className="skeleton" style={{ height: 160, marginTop: 24 }} />;
  if (!data.payments_on || !data.plans.some((p) => p.prices.some((x) => x.buyable))) return null;

  async function act(plan: Offer) {
    setBusy(plan.id); setError(''); setNotice('');
    try {
      if (subscribed) {
        const r = await authed<{ kind: string; effective: string }>('/api/account/billing/change', { method: 'POST', body: JSON.stringify({ plan: plan.id, interval, currency: chosen }) });
        setNotice(`Done: your ${r.kind} takes effect ${r.effective}. Your plan updates here once the payment service confirms it.`);
        onChanged();
      } else {
        const { url } = await authed<{ url: string }>('/api/account/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: plan.id, interval, currency: chosen, ...(code.trim() ? { coupon_code: code.trim() } : {}) }) });
        window.location.href = url;
        return;
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not complete that.'); }
    setBusy('');
  }

  return (
    <section style={{ marginTop: 32 }} aria-labelledby="plans-h">
      <h2 id="plans-h" style={{ fontSize: 22 }}>{subscribed ? 'Change plan' : 'Choose a plan'}</h2>
      <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' }}>
        {!subscribed && periods.has('year') && periods.has('month') && (
          <span role="group" aria-label="Billing period" style={{ display: 'inline-flex', gap: 6 }}>
            <button className={`btn${interval === 'month' ? ' btn-primary' : ''}`} aria-pressed={interval === 'month'} onClick={() => setIntervalChoice('month')}>Monthly</button>
            <button className={`btn${interval === 'year' ? ' btn-primary' : ''}`} aria-pressed={interval === 'year'} onClick={() => setIntervalChoice('year')}>Yearly</button>
          </span>
        )}
        {currencies.length > 1 && !subscribed && (
          <label>Currency <select className="input" value={chosen} onChange={(e) => setCurrency(e.target.value)}>{currencies.map((c) => <option key={c}>{c}</option>)}</select></label>
        )}
        {!subscribed && <label>Discount code <input className="input" value={code} maxLength={40} onChange={(e) => setCode(e.target.value)} placeholder="Optional" autoComplete="off" /></label>}
      </p>
      {subscribed && <p className="note">You can change plan within your billing period ({billing.interval === 'year' ? 'yearly' : 'monthly'}) and currency ({billing.currency}). To switch period or currency, cancel and subscribe again after your current period ends. Upgrades start now; downgrades start at the end of the period you have paid for.</p>}
      {notice && <p role="status" className="alert" style={{ marginTop: 12 }}>{notice}</p>}
      {error && <p role="alert" className="alert bad" style={{ marginTop: 12 }}>{error}</p>}
      {!chosen && <p className="note" role="status">No plan is priced for your country with this billing period yet.</p>}
      <div className="grid g3" style={{ marginTop: 16, alignItems: 'stretch' }}>
        {data.plans.map((p) => {
          const price = p.prices.find((x) => x.interval === interval && x.currency === chosen && x.buyable);
          if (!price) return null;
          const here = p.id === current;
          const label = subscribed ? ((rank[p.id] ?? 0) > (rank[current] ?? 0) ? 'Upgrade' : 'Downgrade') : 'Subscribe';
          return (
            <div key={p.id} className={`card price-card${here ? ' live' : ''}`}>
              {here && <span className="tag">Your plan</span>}
              <h3 style={{ marginTop: 0 }}>{p.name}</h3>
              <div className="price">{money(price.amount_minor, price.currency)}<small> / {interval === 'year' ? 'year' : 'month'}</small></div>
              <ul className="checks">
                {LIMIT_LINES.map(([k, text]) => <li key={k}>{p.limits[k].toLocaleString('en-US')} {text}</li>)}
                {p.highlights.map((h) => <li key={h}>{h}</li>)}
              </ul>
              {!here && <button className="btn btn-primary" disabled={Boolean(busy)} onClick={() => act(p)}>{busy === p.id ? 'Working…' : `${label} to ${p.name}`}</button>}
            </div>
          );
        })}
      </div>
      {(() => { const missing = data.plans.filter((p) => p.prices.some((x) => x.buyable) && !p.prices.some((x) => x.interval === interval && x.currency === chosen && x.buyable)).map((p) => p.name); return missing.length && chosen ? <p className="note" role="status">Not offered in {chosen} {interval === 'year' ? 'yearly' : 'monthly'} yet: {missing.join(', ')}. Pick another currency or billing period to see {missing.length === 1 ? 'its price' : 'their prices'}. We do not convert prices.</p> : null; })()}
      <p className="note">Prices are shown in {chosen || 'the chosen currency'} and taxes may be added at payment. Payments are taken by Razorpay on its own page. Limits are fair-use allowances, not unlimited use.</p>
    </section>
  );
}

interface Payment { id: number; status: 'captured' | 'failed' | 'refunded'; amount_minor: number; currency: string; plan: string | null; interval: string | null; failure_reason: string | null; occurred_at: string; receipt: string }

export function PaymentHistory() {
  const [rows, setRows] = useState<Payment[] | null>(null);
  useEffect(() => { authed<Payment[]>('/api/account/billing/history').then(setRows).catch(() => setRows([])); }, []);
  if (!rows || rows.length === 0) return null;
  return (
    <section style={{ marginTop: 32 }} aria-labelledby="hist-h">
      <h2 id="hist-h" style={{ fontSize: 22 }}>Payments</h2>
      <div className="table-wrap" style={{ marginTop: 10 }}>
        <table>
          <thead><tr><th align="left">Date</th><th align="left">Plan</th><th align="right">Amount</th><th align="left">Status</th><th align="left">Receipt</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{new Date(r.occurred_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                <td>{r.plan ?? ''}{r.interval ? ` (${r.interval === 'year' ? 'yearly' : 'monthly'})` : ''}</td>
                <td align="right">{money(r.amount_minor, r.currency)}</td>
                <td>{r.status === 'captured' ? 'Paid' : r.status === 'failed' ? `Failed${r.failure_reason ? `: ${r.failure_reason}` : ''}` : 'Refunded'}</td>
                <td>{r.receipt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">Receipts come from the payment service. Keep the receipt number if you need an invoice for your records.</p>
    </section>
  );
}
