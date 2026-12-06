'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useField } from '@/components/field/data';
import { Documents } from '@/components/field/documents';
import { nameOf } from '@/components/field/list';
import { day, fromInput, stepOf, STEP_LABEL, toInput, whenLabel } from '@/components/field/pipeline';
import { InviteLink } from '@/components/inviteLink';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { CUSTOMER_STATUS_LABEL } from '@/lib/text';
import type { Customer, CustomerStatus, NewInvite } from '@/lib/types';
import { useAction } from '@/lib/useLoad';

const CHOICES: CustomerStatus[] = ['visited', 'interested', 'not_interested'];

function useChange(id: string) {
  const { reload } = useField();
  const action = useAction();
  const change = (body: Record<string, string | null>) => action.run(async () => {
    await api(`/sales/customers/${id}`, { method: 'PATCH', body });
    await reload();
  });
  return { ...action, change };
}

function Standing({ customer }: { customer: Customer }) {
  const { busy, error, change } = useChange(customer.id);
  return (
    <Panel title="How did it go?">
      <div className="flex flex-wrap gap-2 p-5" role="group" aria-label="Status">
        {CHOICES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={customer.status === s}
            disabled={busy}
            onClick={() => void change({ status: s })}
            className={cx('min-h-11 rounded-md border px-4 text-[13.5px] font-semibold', customer.status === s ? 'border-accent bg-soft text-deep' : 'border-line bg-surface text-body hover:border-gold')}
          >
            {CUSTOMER_STATUS_LABEL[s]}
          </button>
        ))}
      </div>
      {error && <div className="px-5 pb-5"><Notice tone="error">{error}</Notice></div>}
    </Panel>
  );
}

function NextVisit({ customer }: { customer: Customer }) {
  const { busy, error, change } = useChange(customer.id);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change({ nextVisitAt: fromInput(String(new FormData(event.currentTarget).get('at'))) });
  }

  return (
    <Panel title="Next visit" note={customer.nextVisitAt ? whenLabel(customer.nextVisitAt) : 'Nothing planned'}>
      <form key={customer.nextVisitAt ?? 'none'} onSubmit={submit} className="flex flex-wrap items-end gap-3 p-5">
        <div className="min-w-0 flex-1"><Field label="Date and time"><input name="at" type="datetime-local" required defaultValue={toInput(customer.nextVisitAt)} className="control" /></Field></div>
        <Button type="submit" busy={busy}>Save</Button>
        {customer.nextVisitAt && <Button busy={busy} onClick={() => void change({ nextVisitAt: null })}>Clear</Button>}
      </form>
      {error && <div className="px-5 pb-5"><Notice tone="error">{error}</Notice></div>}
    </Panel>
  );
}

function SignUp({ customer }: { customer: Customer }) {
  const { reload } = useField();
  const { busy, error, run } = useAction();
  const [invite, setInvite] = useState<NewInvite | null>(null);
  const state = customer.invitationExpiresAt
    ? `A link is waiting, until ${day(customer.invitationExpiresAt)}`
    : customer.linkLapsedAt ? `The last link ran out on ${day(customer.linkLapsedAt)}` : 'No link sent yet';

  const make = () => run(async () => {
    setInvite(await api<NewInvite>(`/sales/customers/${customer.id}/invitation`, { method: 'POST' }));
    await reload();
  });

  return (
    <Panel title="Sign-up link" note={state}>
      <div className="space-y-4 p-5">
        <p className="text-muted">When they are ready to buy, make their link and send it to them. A new link cancels the earlier one.</p>
        <Button tone="primary" busy={busy} onClick={() => void make()} className="w-full sm:w-auto">{customer.invitationExpiresAt ? 'Make a new link' : 'Make sign-up link'}</Button>
        {invite && <InviteLink invite={invite} who={customer.contactName} />}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Panel>
  );
}

function Details({ customer }: { customer: Customer }) {
  const { busy, error, change } = useChange(customer.id);
  const [saved, setSaved] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    setSaved(false);
    void change({ contactName: text('contactName'), contactPhone: text('contactPhone'), area: text('area'), notes: text('notes') }).then(setSaved);
  }

  return (
    <Panel title="Notes and contact">
      <form onSubmit={submit} onChange={() => setSaved(false)} className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Person"><input name="contactName" required minLength={2} maxLength={120} defaultValue={customer.contactName} className="control" /></Field>
        <Field label="Phone"><input name="contactPhone" type="tel" maxLength={30} defaultValue={customer.contactPhone ?? ''} className="control" /></Field>
        <Field label="Area or city"><input name="area" required minLength={2} maxLength={80} defaultValue={customer.area} className="control" /></Field>
        <div className="sm:col-span-2"><Field label="Notes"><textarea name="notes" maxLength={2000} rows={4} defaultValue={customer.notes} className="control py-2" /></Field></div>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <div className="flex items-center gap-4 sm:col-span-2">
          <Button type="submit" busy={busy}>Save notes</Button>
          {saved && <span role="status" className="text-accent">Saved</span>}
        </div>
      </form>
    </Panel>
  );
}

function HandOver({ customer }: { customer: Customer }) {
  const { team } = useField();
  const { busy, error, change } = useChange(customer.id);
  const others = team.filter((p) => p.userId !== customer.salespersonId);
  if (!others.length) return null;
  return (
    <Panel title="Salesperson" note={`Handled by ${customer.salespersonName ?? 'platform staff'}`}>
      <div className="space-y-3 p-5">
        <select aria-label="Give to someone else" value="" disabled={busy} onChange={(e) => void change({ salespersonId: e.target.value })} className="control max-w-sm">
          <option value="" disabled>Give to someone else…</option>
          {others.map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}
        </select>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Panel>
  );
}

export default function Business() {
  const { customerId } = useParams<{ customerId: string }>();
  const { customers, options } = useField();
  const customer = customers.find((c) => c.id === customerId);

  if (!customer) {
    return <Notice>This business is not on your list. <Link href="/sales/businesses" className="link">All my businesses</Link></Notice>;
  }
  const joined = customer.status === 'joined';

  return (
    <>
      <PageHeader
        title={customer.businessName}
        note={`${STEP_LABEL[stepOf(customer)]} · ${nameOf(options.industries, customer.industry)} · ${customer.area}, ${nameOf(options.countries, customer.country)}`}
        actions={customer.contactPhone && (
          <a href={`tel:${customer.contactPhone}`} className="inline-flex min-h-11 items-center rounded-md border border-accent bg-accent px-5 text-[13.5px] font-semibold text-[#04120b]">Call {customer.contactName}</a>
        )}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          {joined ? (
            <Notice>{customer.businessName} joined{customer.joinedAt ? ` on ${day(customer.joinedAt)}` : ''}. Their account is theirs to run.</Notice>
          ) : (
            <>
              <Standing customer={customer} />
              <NextVisit customer={customer} />
              <Documents key={customer.id} customer={customer} />
              <SignUp customer={customer} />
            </>
          )}
        </div>
        <div className="space-y-6">
          <Details key={customer.id} customer={customer} />
          <HandOver customer={customer} />
        </div>
      </div>
    </>
  );
}
