'use client';

import { useEffect, useMemo, useState } from 'react';
import { authed } from '@/lib/auth';
import { offers, type Offer, type Offers } from '@/lib/api';
import { money } from '@/lib/format';
import { yearlySaving } from '@/lib/pricing';
import { useI18n } from './I18n';

export interface BillingInfo {
  status: 'none' | 'pending' | 'active' | 'past_due';
  /** True for a one-time PayU or Cashfree payment, which does not renew. */
  once?: boolean;
  provider?: string | null;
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
  const subscribed = billing.status === 'active' && !billing.once;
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
  const once = <PassPicker data={data} current={current} billing={billing} />;
  if (!data.payments_on || !data.plans.some((p) => p.prices.some((x) => x.buyable))) return once;
  if (billing.once) return once;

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
          // A trial or gifted days put someone on a plan they have not bought; they must still be able to buy it.
          const here = p.id === current && (billing.status === 'active' || billing.status === 'past_due');
          const label = subscribed ? ((rank[p.id] ?? 0) > (rank[current] ?? 0) ? 'Upgrade' : 'Downgrade') : 'Subscribe';
          const saving = interval === 'year' ? yearlySaving(p.prices.filter((x) => x.buyable), chosen) : null;
          return (
            <div key={p.id} className={`card price-card${here || p.recommended ? ' live' : ''}`}>
              {here ? <span className="tag">Your plan</span> : p.recommended && <span className="tag">Recommended</span>}
              <h3 style={{ marginTop: 0 }}>{p.name}</h3>
              <div className="price">{money(price.amount_minor, price.currency)}<small> / {interval === 'year' ? 'year' : 'month'}</small></div>
              {saving && <p className="price-note"><b className="save">Save {money(saving.amount, chosen)} a year</b></p>}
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
      {!subscribed && once}
    </section>
  );
}

const GATEWAY: Record<string, string> = { payu: 'PayU', cashfree: 'Cashfree' };
type Next = { order: number; payu?: { action: string; fields: Record<string, string> }; cashfree?: { session: string; mode: 'sandbox' | 'production' } };
declare global { interface Window { Cashfree?: (o: { mode: string }) => { checkout: (o: { paymentSessionId: string; redirectTarget: string }) => Promise<unknown> } } }

/** Cashfree's own script, fetched only when someone chooses to pay with it. */
const cashfreeScript = () => new Promise<void>((done, fail) => {
  if (window.Cashfree) return done();
  const s = document.createElement('script');
  s.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
  s.onload = () => done();
  s.onerror = () => { s.remove(); fail(new Error('Could not load the payment page. Please try again.')); };
  document.head.appendChild(s);
});

async function goToGateway(next: Next) {
  if (next.payu) {
    const form = document.createElement('form');
    form.method = 'post'; form.action = next.payu.action;
    for (const [name, value] of Object.entries(next.payu.fields)) { const input = document.createElement('input'); input.type = 'hidden'; input.name = name; input.value = value; form.appendChild(input); }
    document.body.appendChild(form);
    form.submit();
    return;
  }
  if (next.cashfree) {
    await cashfreeScript();
    await window.Cashfree?.({ mode: next.cashfree.mode }).checkout({ paymentSessionId: next.cashfree.session, redirectTarget: '_self' });
  }
}

/** Pay once for a month or a year in rupees. Shown only when a gateway is switched on and a plan has a rupee price. */
function PassPicker({ data, current, billing }: { data: Offers; current: string; billing: BillingInfo }) {
  const { closed } = useI18n();
  const [interval, setPeriod] = useState<'month' | 'year'>('month');
  const [who, setWho] = useState({ name: '', email: '', phone: '' });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const gateways = data.pass_providers ?? [];
  const rows = data.plans.flatMap((p) => { const price = p.prices.find((x) => x.currency === 'INR' && x.interval === interval); return price && (!billing.once || p.id === current) ? [{ plan: p, price }] : []; });
  const anyRupee = data.plans.some((p) => p.prices.some((x) => x.currency === 'INR'));
  if (!gateways.length || !anyRupee || closed.includes('INR') || (billing.status === 'active' && !billing.once)) return null;
  const ready = who.name.trim().length >= 2 && /^\S+@\S+\.\S+$/.test(who.email.trim()) && /^[6-9]\d{9}$/.test(who.phone);

  async function pay(plan: string, provider: string) {
    setBusy(plan + provider); setError('');
    try {
      const next = await authed<Next>('/api/account/billing/pass/checkout', { method: 'POST', body: JSON.stringify({ plan, interval, provider, name: who.name.trim(), email: who.email.trim(), phone: who.phone }) });
      await goToGateway(next);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not start the payment.'); setBusy(''); }
  }

  return (
    <section style={{ marginTop: 32 }} aria-labelledby="once-h">
      <h2 id="once-h" style={{ fontSize: 22 }}>{billing.once ? 'Add more time' : 'Pay once, in rupees'}</h2>
      <p className="note">One payment for one month or one year, for customers in India. It does not renew and nothing is charged later.</p>
      <p style={{ display: 'flex', gap: 6, marginTop: 10 }} role="group" aria-label="Length">
        <button className={`btn${interval === 'month' ? ' btn-primary' : ''}`} aria-pressed={interval === 'month'} onClick={() => setPeriod('month')}>One month</button>
        <button className={`btn${interval === 'year' ? ' btn-primary' : ''}`} aria-pressed={interval === 'year'} onClick={() => setPeriod('year')}>One year</button>
      </p>
      <div className="form-grid thumb-controls">
        <label>Your name<input className="input" autoComplete="name" maxLength={60} value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} /></label>
        <label>Email for the receipt<input className="input" type="email" autoComplete="email" maxLength={120} value={who.email} onChange={(e) => setWho({ ...who, email: e.target.value })} /></label>
        <label>Mobile number (10 digits)<input className="input" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={who.phone} onChange={(e) => setWho({ ...who, phone: e.target.value.replace(/\D/g, '') })} /></label>
      </div>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 12 }}>{error}</p>}
      {rows.length === 0 && <p className="note" role="status">No plan has a rupee price for this length yet.</p>}
      <div className="grid g3" style={{ marginTop: 16, alignItems: 'stretch' }}>
        {rows.map(({ plan: p, price }) => (
          <div key={p.id} className="card price-card">
            <h3 style={{ marginTop: 0 }}>{p.name}</h3>
            <div className="price">{money(price.amount_minor, 'INR')}<small> / {interval === 'year' ? 'one year' : 'one month'}</small></div>
            <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
              {gateways.map((g) => <button key={g} className="btn" disabled={!ready || Boolean(busy)} onClick={() => pay(p.id, g)}>{busy === p.id + g ? 'Opening…' : `Pay with ${GATEWAY[g] ?? g}`}</button>)}
            </p>
          </div>
        ))}
      </div>
      <p className="note">Your name, email and mobile number go to the payment company you choose. Prices may not include tax.</p>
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
