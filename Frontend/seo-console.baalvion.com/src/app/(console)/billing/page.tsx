'use client';

import { cx } from '@baalvion/design';
import { useCallback, useEffect, useState } from 'react';
import { Loading } from '@/components/gate';
import { useMe } from '@/components/me';
import { Button, Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { pay, type Started } from '@/lib/checkout';
import { BASE_PATH } from '@/lib/session';
import { date, number } from '@/lib/text';
import type { Billing } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const money = (minor: number, currency: string) => new Intl.NumberFormat('en', { style: 'currency', currency }).format(minor / 100);
const NAMES = { razorpay: 'Razorpay', payu: 'PayU', cashfree: 'Cashfree', paypal: 'PayPal' } as const;

export default function BillingPage() {
  const { isAdmin } = useMe();
  const { data, error, reload } = useLoad(useCallback(() => api<Billing>('/billing'), []));
  const action = useAction();
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [provider, setProvider] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [returnError, setReturnError] = useState('');

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (!query.get('paid')) return;
    setWaiting(true);
    // Back from PayPal: ask for the approved order to be captured. The plan starts when the payment service confirms.
    const token = query.get('token');
    if (query.get('provider') === 'paypal' && token) {
      void api('/billing/paypal-return', { method: 'POST', body: { token } }).then(() => reload()).catch((e: Error) => setReturnError(e.message));
    }
  }, [reload]);
  // The confirmation arrives from the payment service a little after the buyer finishes.
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void reload(), 4000);
    const stop = setTimeout(() => setWaiting(false), 90_000);
    return () => { clearInterval(timer); clearTimeout(stop); };
  }, [waiting, reload]);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  const chosen = data.providers.find((p) => p.id === provider) ?? data.providers[0];

  const buy = (plan: string) => void action.run(async () => {
    const started = await api<Started>('/billing/checkout', { method: 'POST', body: { plan, period, provider: chosen!.id } });
    const outcome = await pay(started, `${window.location.origin}${BASE_PATH}/public-api/payu-return`);
    if (outcome === 'submitted') setWaiting(true);
    await reload();
  });

  return (
    <>
      <PageHeader title="Plan and payments"
        note={data.current.plan === 'free' ? 'You are on the Free plan.' : `Your ${data.plans.find((p) => p.key === data.current.plan)?.label} plan runs until ${date(data.current.until)}.`} />
      <div className="space-y-6">
        {waiting && <Notice>Waiting for the payment to be confirmed. This page updates by itself.</Notice>}
        {(action.error || returnError) && <Notice tone="error">{action.error || returnError}</Notice>}
        {!data.canBuy && <Notice tone="warn">Plans cannot be bought here yet.</Notice>}
        <div className="flex flex-wrap items-center gap-3">
          {(['month', 'year'] as const).map((p) => (
            <Button key={p} tone={period === p ? 'primary' : 'plain'} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p === 'month' ? '1 month' : '1 year (2 months free)'}</Button>
          ))}
          {data.providers.length > 1 && (
            <label className="ml-auto flex items-center gap-2">Pay with
              <select className="control w-auto" value={chosen?.id} onChange={(e) => setProvider(e.target.value)}>
                {data.providers.map((p) => <option key={p.id} value={p.id}>{NAMES[p.id]} ({p.currency})</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {data.plans.map((p) => (
            <section key={p.key} aria-label={p.label} className={cx('panel flex flex-col gap-3 p-5', p.key === data.current.plan && 'border-accent')}>
              <h2 className="text-[17px]">{p.label}</h2>
              <p className="text-[26px] font-semibold text-ink">{p.prices ? money(p.prices[period], 'USD') : '$0'}<span className="text-[13px] font-normal text-muted"> / {period}</span></p>
              <ul className="space-y-1">
                <li>{p.sites} website{p.sites === 1 ? '' : 's'}</li>
                <li>{number(p.pages)} pages per audit</li>
                <li>{p.auditsPerDay} audits a day</li>
                <li>{p.leadsPerMonth === null ? 'Unlimited' : p.leadsPerMonth} enquiries a month</li>
              </ul>
              <div className="mt-auto">
                {p.key === data.current.plan && <p className="mb-2 font-medium text-deep">Your plan</p>}
                {p.prices && data.canBuy && isAdmin && <Button tone="primary" className="w-full" busy={action.busy} onClick={() => buy(p.key)}>{p.key === data.current.plan ? 'Add more time' : 'Buy'}</Button>}
              </div>
            </section>
          ))}
        </div>
        <p className="text-muted">Plans are paid in advance and do not renew by themselves. Prices are in US dollars; a provider that charges rupees shows the amount before you pay.</p>
        <Panel title="Payments">
          {data.orders.length === 0 ? <Empty>No payments yet.</Empty> : (
            <div className="overflow-x-auto">
              <table className="sheet">
                <thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Through</th><th>State</th><th>Access until</th></tr></thead>
                <tbody>{data.orders.map((o) => (
                  <tr key={o.id}>
                    <td>{date(o.createdAt)}</td><td>{data.plans.find((p) => p.key === o.plan)?.label} · 1 {o.period}</td>
                    <td>{money(Number(o.chargeMinor), o.currency)}</td><td>{NAMES[o.provider]}</td>
                    <td>{{ paid: 'Paid', failed: 'Not completed', created: 'Not confirmed', refunding: 'Refund in progress', refunded: 'Refunded' }[o.status]}</td><td>{date(o.accessUntil)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
