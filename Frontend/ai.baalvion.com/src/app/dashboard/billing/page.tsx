'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api/client';
import { download } from '@/lib/download';
import { BillingDetails } from '@/components/dashboard/billing-details';
import { useIdentity } from '@/lib/auth/identity';
import { openCheckout } from '@/lib/razorpay';
import type { BillingCatalogue } from '@/lib/types';
import { date, money } from '@/lib/format';
import { Badge, Button, ErrorState, LoadingState, Notice, PageHeader, cn, useToast } from '@/components/ui';

interface PaymentRow { id: string; purpose: string; reference: string; amountMinor: number; currency: string; status: string; refundedMinor: number; creditsGranted: number; createdAt: string }

export default function BillingPage() {
  const toast = useToast();
  const params = useSearchParams();
  const { me, refresh } = useIdentity();
  const [cat, setCat] = useState<BillingCatalogue | null>(null);
  const [history, setHistory] = useState<PaymentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const focus = useRef<string | null>(params.get('plan') ?? params.get('pack'));
  const returned = useRef(false);

  const load = useCallback(async () => {
    const [c, h] = await Promise.all([api.get<BillingCatalogue>('/billing/catalogue'), api.get<PaymentRow[]>('/billing/history')]);
    if (!c.ok) return setError(c.error.message);
    setCat(c.data);
    if (h.ok) setHistory(h.data);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function buyPack(code: string) {
    setBusy(code);
    try {
      const r = await api.post<{ keyId: string; orderId: string; amountMinor: number; currency: string; description: string }>('/billing/packs/checkout', { pack: code });
      if (!r.ok) return toast('error', r.error.message);
      const res = await openCheckout({ key: r.data.keyId, order_id: r.data.orderId, amount: r.data.amountMinor, currency: r.data.currency, description: r.data.description });
      if (!res) return;
      const c = await api.post<{ creditsGranted: number }>('/billing/packs/confirm', { orderId: res.razorpay_order_id, paymentId: res.razorpay_payment_id, signature: res.razorpay_signature });
      if (!c.ok) return toast('error', `${c.error.message} If you were charged, your credits will arrive as soon as Razorpay confirms the payment.`);
      toast('ok', `${c.data.creditsGranted.toLocaleString('en-IN')} credits added.`);
      void refresh(); void load();
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  // PayPal is a visit to their site and back.
  async function buyAbroad(code: string) {
    setBusy(`usd-${code}`);
    const r = await api.post<{ approvalUrl: string }>('/billing/paypal/checkout', { pack: code });
    if (!r.ok) { setBusy(null); return toast('error', r.error.message); }
    window.location.assign(r.data.approvalUrl);
  }

  useEffect(() => {
    if (returned.current) return;
    const outcome = params.get('paypal');
    if (!outcome) return;
    returned.current = true;
    const order = params.get('token');
    window.history.replaceState(null, '', '/dashboard/billing');
    if (outcome === 'cancel' || !order) return toast('error', 'The PayPal payment was cancelled. Nothing was charged.');
    api.post<{ creditsGranted: number }>('/billing/paypal/confirm', { orderId: order }).then((r) => {
      if (!r.ok) return toast('error', r.error.message);
      toast('ok', `${r.data.creditsGranted.toLocaleString('en-IN')} credits added.`);
      void refresh();
      void load();
    });
  }, [params, toast, refresh, load]);

  async function subscribe(code: string) {
    setBusy(code);
    try {
      const r = await api.post<{ keyId: string; subscriptionId: string; planName: string }>('/billing/subscription', { plan: code });
      if (!r.ok) return toast('error', r.error.message);
      const res = await openCheckout({ key: r.data.keyId, subscription_id: r.data.subscriptionId, description: `${r.data.planName} plan` });
      if (!res) return;
      const c = await api.post('/billing/subscription/confirm', { subscriptionId: res.razorpay_subscription_id, paymentId: res.razorpay_payment_id, signature: res.razorpay_signature });
      if (!c.ok) return toast('error', c.error.message);
      toast('ok', `You are on the ${r.data.planName} plan.`);
      void refresh(); void load();
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function cancel() {
    if (!confirm('Cancel your subscription? You keep your plan and its credits until the end of the current period.')) return;
    setBusy('cancel');
    const r = await api.post<{ currentPeriodEnd: string | null }>('/billing/subscription/cancel');
    setBusy(null);
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', 'Your subscription will end at the close of this period.');
    void refresh();
  }

  if (error) return <ErrorState message={error} />;
  if (!cat) return <LoadingState rows={4} />;
  const sub = me?.subscription;
  const onPaid = sub && sub.plan !== 'free';

  return (
    <>
      <PageHeader eyebrow="Billing" title="Plan and billing" />
      {!cat.paymentsEnabled && <div className="mb-6"><Notice tone="warn">Online payments are not switched on yet. You can keep using your Free plan credits in the meantime.</Notice></div>}

      <section className="card mb-8 flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="eyebrow">Current plan</p>
          <p className="heading mt-1 text-2xl">{sub?.planName ?? 'Free'}</p>
          {onPaid && sub?.currentPeriodEnd && <p className="mt-1 text-sm text-muted">{sub.cancelAtPeriodEnd ? 'Ends' : 'Renews'} {date(sub.currentPeriodEnd)}</p>}
        </div>
        {onPaid && !sub?.cancelAtPeriodEnd && <Button variant="outline" onClick={cancel} loading={busy === 'cancel'}>Cancel subscription</Button>}
      </section>

      <h2 className="heading mb-4 text-lg">Plans</h2>
      <div className="mb-10 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cat.plans.filter((p) => p.code !== 'enterprise').map((p) => {
          const current = (sub?.plan ?? 'free') === p.code;
          return (
            <div key={p.code} className={cn('card flex flex-col p-5', focus.current === p.code && 'border-accent/60')}>
              <div className="flex items-center justify-between"><p className="heading text-lg">{p.name}</p>{current && <Badge tone="accent">Current</Badge>}</div>
              <p className="mt-2 tabular-nums"><span className="heading text-2xl">{p.priceMinor ? money(p.priceMinor, p.currency) : 'Free'}</span>{p.interval === 'month' && <span className="text-sm text-muted"> /month</span>}</p>
              <p className="mt-1 text-sm text-muted">{p.monthlyCredits.toLocaleString('en-IN')} credits a month</p>
              <div className="mt-auto pt-5">
                {p.code === 'free' || current ? null : p.purchasable ? (
                  <Button className="w-full" variant={focus.current === p.code ? 'primary' : 'secondary'} loading={busy === p.code} disabled={Boolean(onPaid)} onClick={() => subscribe(p.code)}>{onPaid ? 'Cancel current plan first' : `Choose ${p.name}`}</Button>
                ) : <p className="text-center text-xs text-muted">Available soon</p>}
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="heading mb-4 text-lg">Credit packs</h2>
      <div className="mb-10 grid gap-3 sm:grid-cols-3">
        {cat.packs.map((p) => (
          <div key={p.code} className={cn('card p-5', focus.current === p.code && 'border-accent/60')}>
            <p className="heading text-xl tabular-nums">{p.credits.toLocaleString('en-IN')} credits</p>
            <p className="text-sm text-muted">{money(p.priceMinor, p.currency)}{p.validDays ? ` · valid ${p.validDays} days` : ''}</p>
            <Button className="mt-4 w-full" variant="secondary" disabled={!cat.paymentsEnabled} loading={busy === p.code} onClick={() => buyPack(p.code)}>Buy</Button>
            {cat.internationalEnabled && p.usdPriceMinor ? <Button className="mt-2 w-full" variant="ghost" loading={busy === `usd-${p.code}`} onClick={() => buyAbroad(p.code)}>Pay US${(p.usdPriceMinor / 100).toFixed(2)} with PayPal</Button> : null}
          </div>
        ))}
      </div>

      <div className="mb-10"><BillingDetails /></div>

      <h2 className="heading mb-4 text-lg">Payments</h2>
      {!history || history.length === 0 ? <p className="text-sm text-muted">No payments yet.</p> : (
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-xs text-muted"><tr><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">For</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Amount</th><th className="px-4 py-3"><span className="sr-only">Receipt</span></th></tr></thead>
            <tbody className="divide-y divide-line">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-3 text-muted">{date(h.createdAt)}</td>
                  <td className="px-4 py-3">{h.purpose === 'subscription' ? 'Subscription' : 'Credit pack'} <span className="text-muted">· {h.creditsGranted.toLocaleString('en-IN')} credits</span></td>
                  <td className="px-4 py-3"><Badge tone={h.status === 'captured' ? 'ok' : h.status === 'failed' ? 'danger' : 'warn'}>{h.status.replace('_', ' ')}</Badge></td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(h.amountMinor, h.currency)}{h.refundedMinor > 0 && <span className="block text-xs text-muted">−{money(h.refundedMinor, h.currency)} refunded</span>}</td>
                  <td className="px-4 py-3 text-right">
                    {['captured', 'partially_refunded', 'refunded'].includes(h.status) && (
                      <button type="button" className="focus-ring text-xs font-medium underline underline-offset-2" onClick={async () => {
                        const r = await download(`/billing/payments/${h.id}/receipt`, 'receipt.pdf');
                        if (!r.ok) toast('error', r.message);
                      }}>Receipt</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
