'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { SetupList, WeekFigures } from '@/components/activity';
import { Loading } from '@/components/gate';
import { SectorChoice } from '@/components/sectors';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { UsageFacts } from '@/components/usage';
import { api } from '@/lib/api';
import { useDesk } from '@/lib/desk';
import { formatDate, formatMoney } from '@/lib/text';
import type { AccountNumbers, BusinessActivity, Plan, PlatformAccount, Subscription } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const today = () => new Date().toLocaleDateString('en-CA');
const AMOUNT = '\\d{1,10}(\\.\\d{1,2})?';

function Start({ base, plans, onDone }: { base: string; plans: Plan[]; onDone: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [planId, setPlanId] = useState('');
  const chosen = plans.find((p) => p.id === planId) ?? plans[0];

  if (!chosen) {
    return <Panel title="Put on a plan"><p className="p-5 text-muted">No plan is offered yet. <Link href="/money/plans" className="link">Add a plan</Link></p></Panel>;
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      await api(`${base}/subscriptions`, {
        method: 'POST',
        body: { planId: chosen!.id, startsOn: form.get('startsOn'), price: String(form.get('price')).trim() },
      });
      await onDone();
    });
  }

  return (
    <Panel title="Put on a plan">
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-3">
        <Field label="Plan">
          <select value={chosen.id} onChange={(e) => setPlanId(e.target.value)} className="control">
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatMoney(p.currency, p.price)}</option>)}
          </select>
        </Field>
        <Field label="Starts on"><input name="startsOn" type="date" required defaultValue={today()} className="control" /></Field>
        <Field label={`Agreed price (${chosen.currency})`} hint="Change it to give a discount">
          <input key={chosen.id} name="price" required inputMode="decimal" pattern={AMOUNT} defaultValue={chosen.price} className="control font-mono" />
        </Field>
        {error && <div className="sm:col-span-3"><Notice tone="error">{error}</Notice></div>}
        <div className="sm:col-span-3"><Button type="submit" tone="primary" busy={busy}>Start plan</Button></div>
      </form>
    </Panel>
  );
}

function Sold({ base, subscription, data, onDone }: { base: string; subscription: Subscription; data: PlatformAccount; onDone: () => Promise<void> }) {
  const payment = useAction();
  const ending = useAction();
  const [cancelling, setCancelling] = useState(false);
  const url = `${base}/subscriptions/${subscription.id}`;
  const payments = data.payments.filter((p) => p.subscriptionId === subscription.id);

  function pay(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void payment.run(async () => {
      await api(`${url}/payments`, {
        method: 'POST',
        body: { amount: String(form.get('amount')).trim(), receivedOn: form.get('receivedOn'), reference: String(form.get('reference')).trim() },
      });
      element.reset();
      await onDone();
    });
  }

  function cancel(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason')).trim();
    void ending.run(async () => {
      await api(`${url}/cancel`, { method: 'POST', body: { reason } });
      setCancelling(false);
      await onDone();
    });
  }

  return (
    <Panel title={`${subscription.planName} · ${subscription.endsOn ? `${formatDate(subscription.startsOn)} until ${formatDate(subscription.endsOn)}` : `permanent from ${formatDate(subscription.startsOn)}`}`}>
      <div className="p-5">
        <p>
          Received {formatMoney(subscription.currency, subscription.paid)} of {formatMoney(subscription.currency, subscription.price)}.
          {subscription.cancelledAt && <span className="text-danger"> Cancelled: {subscription.cancelReason}</span>}
        </p>
        {payments.length > 0 && (
          <ul className="mt-2 text-[13px] text-muted">
            {payments.map((p) => <li key={p.id}>{formatDate(p.receivedOn)} · {formatMoney(subscription.currency, p.amount)} · {p.reference}</li>)}
          </ul>
        )}
        <form onSubmit={pay} className="mt-4 grid gap-3 sm:grid-cols-3">
          <Field label={`Amount received (${subscription.currency})`}><input name="amount" required inputMode="decimal" pattern={AMOUNT} className="control font-mono" /></Field>
          <Field label="Received on"><input name="receivedOn" type="date" required defaultValue={today()} className="control" /></Field>
          <Field label="Bank or receipt reference"><input name="reference" required minLength={3} maxLength={120} className="control" /></Field>
          {payment.error && <div className="sm:col-span-3"><Notice tone="error">{payment.error}</Notice></div>}
          <div className="sm:col-span-3"><Button type="submit" busy={payment.busy}>Record payment</Button></div>
        </form>
        {!subscription.cancelledAt && !cancelling && <Button tone="danger" className="mt-4" onClick={() => setCancelling(true)}>Cancel this plan</Button>}
        {cancelling && (
          <form onSubmit={cancel} className="mt-4 space-y-3 border-t border-line pt-4">
            <Field label="Why is it being cancelled?"><input name="reason" required minLength={3} maxLength={300} className="control" /></Field>
            <p className="text-[13px] text-muted">Recorded payments stay. Any refund is made outside this system.</p>
            {ending.error && <Notice tone="error">{ending.error}</Notice>}
            <div className="flex gap-2">
              <Button type="submit" tone="danger" busy={ending.busy}>Confirm cancellation</Button>
              <Button onClick={() => setCancelling(false)}>Keep it</Button>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}

function Working({ accountId }: { accountId: string }) {
  const { data, error, reload } = useLoad(useCallback(() => api<BusinessActivity>(`/platform/activity/${accountId}`), [accountId]));
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  return (
    <>
      <WeekFigures business={data} />
      <SetupList business={data} />
      <SectorChoice business={data} onDone={reload} />
    </>
  );
}

function Numbers({ accountId }: { accountId: string }) {
  const load = useCallback(() => api<AccountNumbers>(`/platform/voice/accounts/${accountId}`), [accountId]);
  const { data, error, reload } = useLoad(load);
  const action = useAction();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void action.run(async () => {
      await api('/platform/voice/lines', {
        method: 'POST', body: { workspaceId: accountId, phone: String(form.get('phone')).trim(), agentId: form.get('agentId') },
      });
      element.reset();
      await reload();
    });
  }

  const remove = (id: string) => action.run(async () => {
    await api(`/platform/voice/lines/${id}/remove`, { method: 'POST' });
    await reload();
  });

  return (
    <Panel title="Numbers an agent answers">
      {data && data.lines.length > 0 && (
        <ul>
          {data.lines.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-2.5">
              <span><span className="font-mono">{l.phone}</span> · {data.agents.find((a) => a.id === l.agentId)?.name ?? 'an agent that can no longer answer'}</span>
              <Button busy={action.busy} onClick={() => void remove(l.id)}>Detach</Button>
            </li>
          ))}
        </ul>
      )}
      {data && data.agents.length === 0 && <p className="p-5 text-muted">This business has no published agent that answers calls.</p>}
      {data && data.agents.length > 0 && (
        <form onSubmit={submit} className="grid items-end gap-3 p-5 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Rented number"><input name="phone" type="tel" required minLength={6} maxLength={30} placeholder="+91…" className="control font-mono" /></Field>
          <Field label="Answered by"><select name="agentId" className="control">{data.agents.map((a) => <option key={a.id} value={a.id}>{a.name} · v{a.version}</option>)}</select></Field>
          <Button type="submit" busy={action.busy}>Attach number</Button>
        </form>
      )}
      {(error || action.error) && <div className="px-5 pb-4 pt-2"><Notice tone="error">{error ?? action.error}</Notice></div>}
    </Panel>
  );
}

export default function Account() {
  const { accountId } = useParams<{ accountId: string }>();
  const base = `/platform/accounts/${accountId}`;
  const loadAccount = useCallback(() => api<PlatformAccount>(base), [base]);
  const loadPlans = useCallback(() => api<Plan[]>('/platform/plans'), []);
  const account = useLoad(loadAccount);
  const desk = useDesk();
  const changed = async () => { await Promise.all([account.reload(), desk.reload()]); };
  const plans = useLoad(loadPlans);
  const error = account.error ?? plans.error;
  const data = account.data;

  return (
    <>
      <PageHeader title={data?.workspace.name ?? 'Business'} actions={<Link href="/businesses" className="link">All businesses</Link>} />
      {error && <Notice tone="error">{error}</Notice>}
      {!error && (!data || !plans.data) && <Loading />}
      {data && plans.data && (
        <div className="space-y-6">
          <Panel title="Today">{data.current ? <UsageFacts usage={data.current} /> : <p className="p-5 text-muted">No plan covers today. Agent calls for customers are paused.</p>}</Panel>
          {!data.workspace.isDemo && <Working accountId={accountId} />}
          {data.subscriptions.map((s) => <Sold key={s.id} base={base} subscription={s} data={data} onDone={changed} />)}
          {!data.workspace.isDemo && <Numbers accountId={accountId} />}
          {data.workspace.isDemo ? (
            <Notice>This is a demo account. It cannot be put on a plan.</Notice>
          ) : (
            <Start base={base} plans={plans.data.filter((p) => !p.retired)} onDone={changed} />
          )}
        </div>
      )}
    </>
  );
}
