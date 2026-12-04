'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { BILLING_LABEL, formatMoney } from '@/lib/text';
import type { Plan } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

function AddPlan({ onAdded }: { onAdded: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [billing, setBilling] = useState<Plan['billing']>('yearly');

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    void run(async () => {
      await api('/platform/plans', {
        method: 'POST',
        body: {
          name: text('name'),
          currency: text('currency'),
          price: text('price'),
          billing,
          minutesPerYear: Number(text('minutes')),
          extraMinutePrice: text('extra') || undefined,
        },
      });
      element.reset();
      setBilling('yearly');
      await onAdded();
    });
  }

  return (
    <Panel title="Add a plan">
      <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-3">
        <Field label="Name"><input name="name" required minLength={2} maxLength={80} className="control" /></Field>
        <Field label="Price" hint="Digits only, such as 2000"><input name="price" required inputMode="decimal" pattern="\d{1,10}(\.\d{1,2})?" className="control font-mono" /></Field>
        <Field label="Currency"><select name="currency" className="control">{['USD', 'INR', 'AED', 'SGD', 'GBP'].map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Paid">
          <select value={billing} onChange={(e) => setBilling(e.target.value as Plan['billing'])} className="control">
            <option value="yearly">{BILLING_LABEL.yearly}</option>
            <option value="lifetime">{BILLING_LABEL.lifetime}</option>
          </select>
        </Field>
        <Field label="Call minutes included per year"><input name="minutes" type="number" required min={0} max={10000000} className="control" /></Field>
        <Field label="Price of an extra minute" hint="Leave empty if not decided"><input name="extra" inputMode="decimal" pattern="\d{1,6}(\.\d{1,4})?" className="control font-mono" /></Field>
        {billing === 'lifetime' && (
          <div className="sm:col-span-3"><Notice tone="warn">A permanent plan is paid once, but its minutes cost you money every year. Set a yearly amount you can afford for many years.</Notice></div>
        )}
        {error && <div className="sm:col-span-3"><Notice tone="error">{error}</Notice></div>}
        <div className="sm:col-span-3"><Button type="submit" tone="primary" busy={busy}>Add plan</Button></div>
      </form>
    </Panel>
  );
}

export default function Plans() {
  const load = useCallback(() => api<Plan[]>('/platform/plans'), []);
  const { data, error, reload } = useLoad(load);
  const action = useAction();

  const retire = (id: string) => action.run(async () => {
    await api(`/platform/plans/${id}/retire`, { method: 'POST' });
    await reload();
  });

  return (
    <>
      <PageHeader title="Plans" note="To change a price, retire the plan and add a new one. Businesses already on it keep their terms." />
      {(error || action.error) && <Notice tone="error">{error ?? action.error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          <Panel title="Plans">
            {data.length === 0 ? (
              <p className="p-4 text-muted">No plans yet.</p>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="sheet">
                  <thead><tr><th>Name</th><th>Price</th><th>Paid</th><th>Minutes a year</th><th>Extra minute</th><th><span className="sr-only">Retire</span></th></tr></thead>
                  <tbody>
                    {data.map((p) => (
                      <tr key={p.id} className={p.retired ? 'text-muted' : undefined}>
                        <td>{p.name}</td>
                        <td className="whitespace-nowrap">{formatMoney(p.currency, p.price)}</td>
                        <td>{BILLING_LABEL[p.billing]}</td>
                        <td className="font-mono">{p.minutesPerYear}</td>
                        <td className="whitespace-nowrap">{p.extraMinutePrice ? `${p.currency} ${p.extraMinutePrice}` : 'Not set'}</td>
                        <td className="text-right">{p.retired ? 'Retired' : <Button busy={action.busy} onClick={() => void retire(p.id)}>Retire</Button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          <AddPlan onAdded={reload} />
        </div>
      )}
    </>
  );
}
