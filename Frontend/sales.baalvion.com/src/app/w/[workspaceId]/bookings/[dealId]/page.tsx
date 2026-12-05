'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { todayIn } from '@/components/book/time';
import { Loading } from '@/components/gate';
import { Finish, RequestRow } from '@/components/property/rows';
import { Button, Empty, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import {
  CHECKLIST_LABEL, CONFIGURATION_LABEL, date, DEAL_LABEL, DEAL_STEPS, NEXT_STEP_LABEL, plain, price, REQUEST_LABEL, type Deal, type ServiceRequest,
} from '@/lib/property';
import { leadName } from '@/lib/text';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

type Detail = Deal & { requests: ServiceRequest[] };

export default function BookingPage() {
  const { dealId } = useParams<{ dealId: string }>();
  const { workspace, base, path, canManage } = useWorkspace();
  const url = `${base}/property/bookings/${dealId}`;
  const load = useCallback(() => api<Detail>(url), [url]);
  const { data: deal, error, reload } = useLoad(load);
  const action = useAction();
  const [saved, setSaved] = useState(false);

  const send = (target: string, body: unknown, method = 'POST') => action.run(async () => {
    setSaved(false);
    try {
      await api(target, { method, body });
    } finally {
      await reload();
    }
  });

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!deal) return <Loading />;
  const cancelled = deal.status === 'cancelled';
  const next = deal.status === 'cancelled' || deal.status === 'completed' ? null : DEAL_STEPS[DEAL_STEPS.indexOf(deal.status) + 1];
  const today = todayIn(workspace.timezone);
  const buyer = leadName({ ...deal, email: null });
  const open = deal.requests.filter((r) => r.status === 'open');
  const done = deal.requests.filter((r) => r.status === 'done');

  function saveMoney(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '').replace(/[,\s]/g, '') || null;
    void send(`${url}/money`, {
      agreedPrice: read('agreedPrice'), tokenAmount: read('tokenAmount'),
      tokenReference: String(form.get('tokenReference') ?? '').trim(), tokenOn: String(form.get('tokenOn') ?? '') || null,
    }, 'PUT').then(setSaved);
  }

  function addRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void send(`${url}/requests`, { kind: form.get('kind'), detail: String(form.get('detail')).trim(), dueOn: String(form.get('dueOn')) || null })
      .then((ok) => ok && element.reset());
  }

  return (
    <>
      <p className="mb-3 text-[13px]"><Link href={`${path}/bookings`} className="link">All bookings</Link></p>
      <PageHeader
        title={buyer}
        note={
          <span className="flex flex-wrap gap-x-5 gap-y-1">
            <span>{deal.projectName}, {deal.code} · {CONFIGURATION_LABEL[deal.configuration]}</span>
            <span>List price {price(deal.currency, deal.listPrice)}</span>
            <Link href={`${path}/leads/${deal.leadId}`} className="link">The buyer</Link>
          </span>
        }
      />
      <div className="space-y-6">
        {action.error && <Notice tone="error">{action.error}</Notice>}
        {deal.holdExpired && <Notice tone="warn">The hold ran out on {date(deal.holdUntil)}. Take the booking forward, or cancel it so the home is free again.</Notice>}

        <Panel title="Where it stands">
          {cancelled ? <p className="px-5 py-4">Cancelled: {deal.cancelReason}</p> : (
            <ol className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
              {DEAL_STEPS.map((step, i) => {
                const reached = i <= DEAL_STEPS.indexOf(deal.status as (typeof DEAL_STEPS)[number]);
                return (
                  <li key={step} aria-current={step === deal.status ? 'step' : undefined} className="bg-surface px-4 py-3">
                    <span className={cx('block border-t-[3px] pt-2 font-medium', reached ? 'border-accent text-ink' : 'border-line text-muted')}>{DEAL_LABEL[step]}</span>
                    {step === 'held' && deal.status === 'held' && <span className="text-[12.5px] text-muted">until {date(deal.holdUntil)}</span>}
                  </li>
                );
              })}
            </ol>
          )}
          {canManage && next && deal.status !== 'cancelled' && deal.status !== 'completed' && (
            <div className="flex flex-wrap items-end gap-2 border-t border-line p-4">
              <Button tone="primary" busy={action.busy} onClick={() => void send(`${url}/advance`, { to: next })}>{NEXT_STEP_LABEL[deal.status]}</Button>
              <Finish label="Cancel this booking" question="Why it is being cancelled" busy={action.busy} onSave={(reason) => void send(`${url}/cancel`, { reason })} />
              {deal.status === 'held' && deal.agreedPrice === null && <p className="w-full text-[13px] text-muted">Write down the agreed price before marking it booked.</p>}
            </div>
          )}
          {!canManage && next && <p className="border-t border-line px-5 py-3 text-muted">A manager takes the booking forward.</p>}
        </Panel>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="Price and token money" note="A record of what was agreed and received. Nothing is charged from here.">
            {canManage && !cancelled ? (
              <form key={`${deal.agreedPrice}-${deal.tokenAmount}-${deal.tokenOn}`} onSubmit={saveMoney} className="grid gap-3 p-4 sm:grid-cols-2">
                <Field label={`Agreed price (${deal.currency})`}><input name="agreedPrice" inputMode="decimal" defaultValue={plain(deal.agreedPrice)} className="control" /></Field>
                <Field label={`Token received (${deal.currency})`}><input name="tokenAmount" inputMode="decimal" defaultValue={plain(deal.tokenAmount)} className="control" /></Field>
                <Field label="Received on"><input type="date" name="tokenOn" max={today} defaultValue={deal.tokenOn ?? ''} className="control" /></Field>
                <Field label="Receipt or reference"><input name="tokenReference" maxLength={120} defaultValue={deal.tokenReference} className="control" /></Field>
                <div className="flex items-center gap-3 sm:col-span-2">
                  <Button type="submit" tone="primary" busy={action.busy}>Save</Button>
                  {saved && <span role="status" className="text-accent">Saved</span>}
                </div>
              </form>
            ) : (
              <dl className="grid grid-cols-[8rem_1fr] gap-y-2 p-4">
                <dt className="text-muted">Agreed price</dt><dd>{deal.agreedPrice ? price(deal.currency, deal.agreedPrice) : '—'}</dd>
                <dt className="text-muted">Token</dt><dd>{deal.tokenAmount ? `${price(deal.currency, deal.tokenAmount)} on ${date(deal.tokenOn)}` : '—'}</dd>
                <dt className="text-muted">Reference</dt><dd className="break-words">{deal.tokenReference || '—'}</dd>
              </dl>
            )}
          </Panel>

          <Panel title="Paperwork and keys">
            <ul className="divide-y divide-line">
              {(Object.keys(CHECKLIST_LABEL) as (keyof typeof CHECKLIST_LABEL)[]).map((item) => (
                <li key={item}>
                  <label className="flex min-h-11 items-center gap-3 px-5 py-2.5">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[rgb(var(--accent))]"
                      checked={deal.checklist.includes(item)}
                      disabled={!canManage || cancelled || action.busy}
                      onChange={(e) => void send(`${url}/checklist`, { item, done: e.target.checked })}
                    />
                    {CHECKLIST_LABEL[item]}
                  </label>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <Panel title="After the sale" note="Anything this buyer needs: handover, papers, repairs, questions">
          {deal.status === 'held' && <Empty>Requests can be added once the home is booked.</Empty>}
          {deal.status !== 'held' && open.length === 0 && done.length === 0 && <Empty>Nothing has been asked for.</Empty>}
          {open.length > 0 && (
            <ul className="divide-y divide-line">
              {open.map((r) => <RequestRow key={r.id} request={{ ...r, fullName: deal.fullName, phone: deal.phone, code: deal.code, projectName: deal.projectName }} onChanged={reload} today={today} />)}
            </ul>
          )}
          {done.length > 0 && (
            <ul className="divide-y divide-line border-t border-line text-muted">
              {done.map((r) => <li key={r.id} className="break-words px-5 py-3">{REQUEST_LABEL[r.kind]}: {r.detail} — done: {r.resolution}</li>)}
            </ul>
          )}
          {!['held', 'cancelled'].includes(deal.status) && (
            <form onSubmit={addRequest} className="grid gap-3 border-t border-line p-4 sm:grid-cols-[10rem_1fr_11rem_auto] sm:items-end">
              <Field label="Kind">
                <select name="kind" className="control">{Object.entries(REQUEST_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              </Field>
              <Field label="What is needed"><input name="detail" required minLength={2} maxLength={500} className="control" /></Field>
              <Field label="Due (if promised)"><input type="date" name="dueOn" className="control" /></Field>
              <Button type="submit" busy={action.busy}>Add</Button>
            </form>
          )}
        </Panel>
      </div>
    </>
  );
}
