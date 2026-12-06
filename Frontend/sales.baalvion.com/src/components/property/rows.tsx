'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { useState } from 'react';
import { Button, Field, Notice, StageTag } from '@/components/ui';
import { api } from '@/lib/api';
import { BAND_LABEL, date, DEAL_LABEL, price, REQUEST_LABEL, wants, type Deal, type OpenRequest, type RankedBuyer, type Score, type WaitingHandover } from '@/lib/property';
import { formatWhen, leadName } from '@/lib/text';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export function Band({ score }: { score: Score }) {
  return (
    <span className={cx('inline-block whitespace-nowrap border-l-[3px] pl-2 text-[13px] font-medium text-ink', score.band === 'hot' ? 'border-accent' : score.band === 'warm' ? 'border-warn' : 'border-line')}>
      {BAND_LABEL[score.band]}
    </span>
  );
}

const who = (person: { fullName: string | null; phone: string | null }) => leadName({ ...person, email: null });

function Name({ id, person }: { id: string; person: { fullName: string | null; phone: string | null } }) {
  const { path } = useWorkspace();
  return <Link href={`${path}/leads/${id}`} className="name break-words underline-offset-4 hover:underline">{who(person)}</Link>;
}

const Phone = ({ number }: { number: string | null }) => (number ? <a href={`tel:${number}`} className="font-mono text-[13px] underline underline-offset-2">{number}</a> : null);

export function RankedRow({ buyer }: { buyer: RankedBuyer }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
      <div className="min-w-0 flex-1 basis-64">
        <p><Name id={buyer.id} person={buyer} /> <span className="ml-2"><Phone number={buyer.phone} /></span></p>
        {wants(buyer) && <p className="text-[13px]">{wants(buyer)}</p>}
        <p className="text-[12.5px] text-muted">{buyer.score.reasons.join(' · ')}</p>
      </div>
      <div className="space-y-1 text-right">
        <p><Band score={buyer.score} /></p>
        <StageTag stage={buyer.stage} />
      </div>
    </li>
  );
}

/** A box that opens under a row to ask for one line of text before finishing something. */
export function Finish({ label, question, busy, onSave }: { label: string; question: string; busy: boolean; onSave: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) return <Button onClick={() => setOpen(true)}>{label}</Button>;
  return (
    <form
      className="flex w-full flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(String(new FormData(e.currentTarget).get('text')).trim());
      }}
    >
      <div className="min-w-0 flex-1 basis-64"><Field label={question}><input name="text" required minLength={2} maxLength={500} autoFocus className="control" /></Field></div>
      <Button type="submit" tone="primary" busy={busy}>Save</Button>
      <Button onClick={() => setOpen(false)}>Not yet</Button>
    </form>
  );
}

export function HandoverRow({ handover, onChanged, named = true }: { handover: WaitingHandover; onChanged: () => Promise<void>; named?: boolean }) {
  const { workspace, base, path, canManage } = useWorkspace();
  const { busy, error, run } = useAction();
  const post = (suffix: string, body?: unknown) => void run(async () => {
    try {
      await api(`${base}/property/handoffs/${handover.id}/${suffix}`, { method: 'POST', body });
    } finally {
      await onChanged();
    }
  });
  const holder = handover.takenByName ?? 'a colleague';

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
      <div className="min-w-0 flex-1 basis-64">
        {named && <p><Name id={handover.leadId} person={handover} /> <span className="ml-2"><Phone number={handover.phone} /></span></p>}
        <p className="break-words">{handover.reason}</p>
        <p className="text-[12.5px] text-muted">
          {formatWhen(handover.createdAt, workspace.timezone)}
          {handover.callId && <> · <Link href={`${path}/records/${handover.callId}`} className="underline underline-offset-2">The call</Link></>}
          {handover.status === 'taken' && ` · with ${holder}`}
          {handover.status === 'done' && ` · closed: ${handover.outcome}`}
        </p>
      </div>
      {handover.status === 'open' && <Button tone="primary" busy={busy} onClick={() => post('take')}>I’ll take this buyer</Button>}
      {/* A salesperson closes only what they took; the service checks this. */}
      {handover.status !== 'done' && (handover.status === 'taken' || canManage) && (
        <Finish label="Close" question="What came of it" busy={busy} onSave={(outcome) => post('done', { outcome })} />
      )}
      {error && <div className="w-full"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

export function DealRow({ deal }: { deal: Deal }) {
  const { path } = useWorkspace();
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
      <div className="min-w-0 flex-1 basis-56">
        <p><Link href={`${path}/bookings/${deal.id}`} className="name break-words underline-offset-4 hover:underline">{who(deal)}</Link></p>
        <p className="text-[13px]">{deal.projectName}, {deal.code} · {price(deal.currency, deal.agreedPrice ?? deal.listPrice)}</p>
      </div>
      <p className="text-right text-[13px]">
        <span className="font-medium text-ink">{DEAL_LABEL[deal.status]}</span>
        {deal.status === 'held' && <span className={cx('block', deal.holdExpired ? 'font-medium text-danger' : 'text-muted')}>{deal.holdExpired ? 'Hold ran out' : 'Held until'} {date(deal.holdUntil)}</span>}
      </p>
    </li>
  );
}

export function RequestRow({ request, onChanged, today }: { request: OpenRequest; onChanged: () => Promise<void>; today: string }) {
  const { base, path } = useWorkspace();
  const { busy, error, run } = useAction();
  const late = request.dueOn !== null && request.dueOn < today;
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
      <div className="min-w-0 flex-1 basis-64">
        <p><Link href={`${path}/bookings/${request.dealId}`} className="name break-words underline-offset-4 hover:underline">{who(request)}</Link> <span className="ml-2 text-[13px] text-muted">{request.projectName}, {request.code}</span></p>
        <p className="break-words">{REQUEST_LABEL[request.kind]}: {request.detail}</p>
        {request.dueOn && <p className={cx('text-[12.5px]', late ? 'font-medium text-danger' : 'text-muted')}>{late ? 'Was due' : 'Due'} {date(request.dueOn)}</p>}
      </div>
      <Finish
        label="Done"
        question="What was done"
        busy={busy}
        onSave={(resolution) => void run(async () => {
          await api(`${base}/property/requests/${request.id}/done`, { method: 'POST', body: { resolution } });
          await onChanged();
        })}
      />
      {error && <div className="w-full"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}
