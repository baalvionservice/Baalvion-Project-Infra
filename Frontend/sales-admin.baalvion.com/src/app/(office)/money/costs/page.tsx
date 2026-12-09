'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { COMPONENT_LABEL, QUOTE_WARNING } from '@/lib/text';
import type { Quote, Rate, Tier } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const BASE = '/platform/costs';
const amount = (value: string) => value.replace(/(\.\d\d\d*?)0+$/, '$1');
const AMOUNT = '\\d{1,8}(\\.\\d{1,6})?';

function useSubmit(path: string, build: (form: FormData) => unknown, after: () => Promise<void>) {
  const action = useAction();
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const body = build(new FormData(element));
    void action.run(async () => {
      await api(`${BASE}${path}`, { method: 'POST', body });
      element.reset();
      await after();
    });
  };
  return { ...action, onSubmit };
}

function Rates({ rates, reload }: { rates: Rate[]; reload: () => Promise<void> }) {
  const add = useSubmit('/rates', (f) => ({
    component: f.get('component'),
    provider: String(f.get('provider')),
    label: String(f.get('label')),
    currency: f.get('currency'),
    amountPerMinute: String(f.get('amount')),
    pulseSeconds: Number(f.get('pulse')),
    source: String(f.get('source')),
    verified: f.get('verified') === 'on',
  }), reload);
  const retire = useAction();

  return (
    <Panel title="Provider rates">
      <form onSubmit={add.onSubmit} className="grid gap-3 p-5 sm:grid-cols-4">
        <Field label="Cost of"><select name="component" className="control">{Object.entries(COMPONENT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Provider"><input name="provider" required minLength={2} maxLength={80} className="control" /></Field>
        <Field label="Plan or description"><input name="label" required minLength={2} maxLength={120} className="control" /></Field>
        <Field label="Currency"><select name="currency" className="control"><option>INR</option><option>USD</option></select></Field>
        <Field label="Amount per minute"><input name="amount" required inputMode="decimal" pattern={AMOUNT} className="control font-mono" /></Field>
        <Field label="Billed in blocks of (seconds)"><input name="pulse" type="number" required min={1} max={600} defaultValue={60} className="control font-mono" /></Field>
        <div className="sm:col-span-2"><Field label="Where this figure comes from"><input name="source" required minLength={3} maxLength={300} placeholder="Quote reference, invoice or web page" className="control" /></Field></div>
        <label className="flex items-center gap-2 sm:col-span-3"><input type="checkbox" name="verified" /> From a signed quote or an invoice</label>
        <div className="sm:text-right"><Button type="submit" tone="primary" busy={add.busy}>Add rate</Button></div>
      </form>
      {(add.error || retire.error) && <div className="px-5 pb-4"><Notice tone="error">{add.error ?? retire.error}</Notice></div>}
      {rates.length > 0 && (
        <div className="overflow-x-auto border-t border-line">
          <table className="sheet">
            <thead><tr><th>Cost of</th><th>Provider</th><th>Per minute</th><th>Block</th><th>Source</th><th>Status</th></tr></thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.id} className={r.retired ? 'text-muted' : undefined}>
                  <td>{COMPONENT_LABEL[r.component]}</td>
                  <td>{r.provider}<span className="block text-[13px] text-muted">{r.label}</span></td>
                  <td className="whitespace-nowrap font-mono">{r.currency} {amount(r.amountPerMinute)}</td>
                  <td className="font-mono">{r.pulseSeconds}s</td>
                  <td className="break-words">{r.source}<span className={r.verified ? 'block text-[13px] text-accent' : 'block text-[13px] text-warn'}>{r.verified ? 'Confirmed' : 'Unconfirmed'}</span></td>
                  <td>{r.retired ? 'Retired' : <Button busy={retire.busy} onClick={() => void retire.run(async () => { await api(`${BASE}/rates/${r.id}/retire`, { method: 'POST' }); await reload(); })}>Retire</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Tiers({ rates, tiers, reload }: { rates: Rate[]; tiers: Tier[]; reload: () => Promise<void> }) {
  const active = rates.filter((r) => !r.retired);
  const add = useSubmit('/tiers', (f) => {
    const usdInr = String(f.get('usdInr') ?? '').trim();
    return {
      name: String(f.get('name')),
      pricePerMinute: String(f.get('price')),
      pricePulseSeconds: Number(f.get('pulse')),
      rateIds: f.getAll('rate'),
      ...(usdInr ? { usdInr } : {}),
    };
  }, reload);
  const retire = useAction();

  return (
    <Panel title="Price tiers">
      {active.length === 0 ? <p className="p-5 text-muted">Add a rate first.</p> : (
        <form onSubmit={add.onSubmit} className="grid gap-3 p-5 sm:grid-cols-4">
          <Field label="Tier name"><input name="name" required minLength={2} maxLength={80} className="control" /></Field>
          <Field label="Selling price per minute (₹)"><input name="price" required inputMode="decimal" pattern={AMOUNT} className="control font-mono" /></Field>
          <Field label="Customer billed in blocks of (s)"><input name="pulse" type="number" required min={1} max={600} defaultValue={60} className="control font-mono" /></Field>
          <Field label="Rupees per US dollar" hint="Needed for dollar rates"><input name="usdInr" inputMode="decimal" pattern="\d{1,5}(\.\d{1,4})?" className="control font-mono" /></Field>
          <fieldset className="sm:col-span-4">
            <legend className="mb-1 text-[13px] font-medium text-ink">Costs in this tier</legend>
            {active.map((r) => (
              <label key={r.id} className="flex items-center gap-2"><input type="checkbox" name="rate" value={r.id} />{COMPONENT_LABEL[r.component]}: {r.provider}, {r.currency} {amount(r.amountPerMinute)}</label>
            ))}
          </fieldset>
          <div><Button type="submit" tone="primary" busy={add.busy}>Add tier</Button></div>
        </form>
      )}
      {(add.error || retire.error) && <div className="px-5 pb-4"><Notice tone="error">{add.error ?? retire.error}</Notice></div>}
      {tiers.length > 0 && (
        <ul className="border-t border-line">
          {tiers.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-b-0">
              <span><strong className="text-ink">{t.name}</strong> <span className="font-mono">₹{amount(t.pricePerMinute)}</span> a minute, {t.rateIds.length} {t.rateIds.length === 1 ? 'cost' : 'costs'}{t.usdInr ? `, ₹${amount(t.usdInr)} a dollar` : ''}</span>
              <Button busy={retire.busy} onClick={() => void retire.run(async () => { await api(`${BASE}/tiers/${t.id}/retire`, { method: 'POST' }); await reload(); })}>Retire</Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Calculator({ tiers }: { tiers: Tier[] }) {
  const { busy, error, run } = useAction();
  const [quote, setQuote] = useState<Quote | null>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setQuote(null);
    void run(async () => {
      setQuote(await api<Quote>(`${BASE}/quote`, { method: 'POST', body: { tierId: form.get('tier'), durationSeconds: Number(form.get('seconds')) } }));
    });
  }

  return (
    <Panel title="Price one call">
      {tiers.length === 0 ? <p className="p-5 text-muted">Add a tier first.</p> : (
        <form onSubmit={submit} onChange={() => setQuote(null)} className="grid items-end gap-3 p-5 sm:grid-cols-[1fr_12rem_auto]">
          <Field label="Tier"><select name="tier" className="control">{tiers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
          <Field label="Call length (seconds)"><input name="seconds" type="number" required min={1} max={14400} defaultValue={90} className="control font-mono" /></Field>
          <Button type="submit" tone="primary" busy={busy}>Calculate</Button>
        </form>
      )}
      {error && <div className="px-5 pb-4"><Notice tone="error">{error}</Notice></div>}
      {quote && (
        <div className="border-t border-line">
          <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
            {[
              ['Cost of this call', `₹${quote.cost}`],
              [`Charged (${quote.billedSeconds}s)`, `₹${quote.revenue}`],
              ['Margin', `₹${quote.margin}${quote.marginPercent === null ? '' : ` (${quote.marginPercent}%)`}`],
              ['Break-even price a minute', `₹${quote.breakEvenPerMinute}`],
            ].map(([label, value]) => (
              <div key={label} className="bg-surface p-5"><dt className="text-[13px] text-muted">{label}</dt><dd className="break-words font-mono text-[22px] text-ink">{value}</dd></div>
            ))}
          </dl>
          <div className="overflow-x-auto border-t border-line">
            <table className="sheet">
              <thead><tr><th>Cost of</th><th>Provider</th><th>Billed</th><th>Amount</th></tr></thead>
              <tbody>
                {quote.components.map((c, i) => (
                  <tr key={i}><td>{COMPONENT_LABEL[c.component]}</td><td>{c.provider}</td><td className="font-mono">{c.billedSeconds}s</td><td className="font-mono">₹{c.cost}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-2 p-5">
            <p>Real cost per minute <span className="font-mono text-ink">₹{quote.costPerMinute}</span>, which is <span className="font-mono text-ink">{quote.timesTarget}×</span> the ₹{quote.targetPerMinute} long-term goal.</p>
            {quote.warnings.map((w) => <Notice key={w} tone={w === 'loses_money' ? 'error' : 'warn'}>{QUOTE_WARNING[w] ?? w}</Notice>)}
          </div>
        </div>
      )}
    </Panel>
  );
}

export default function Costs() {
  const load = useCallback(async () => {
    const [rates, tiers] = await Promise.all([api<Rate[]>(`${BASE}/rates`), api<Tier[]>(`${BASE}/tiers`)]);
    return { rates, tiers };
  }, []);
  const { data, error, reload } = useLoad(load);

  return (
    <>
      <PageHeader title="Costs and prices" note="Enter your own provider rates. None are built in." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          <Rates rates={data.rates} reload={reload} />
          <Tiers rates={data.rates} tiers={data.tiers} reload={reload} />
          <Calculator tiers={data.tiers} />
        </div>
      )}
    </>
  );
}
