'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Empty, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/text';
import type { Booking } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const KINDS: Record<string, string> = {
  dental: 'Dentist', healthcare: 'Clinic or hospital', real_estate: 'Real estate', automotive: 'Automotive',
  education: 'Education', ecommerce: 'Online shop', other: 'Other business',
};
const STATUS = { new: 'New', contacted: 'Contacted', closed: 'Closed' };
const today = () => new Date().toLocaleDateString('en-CA');

function Advance({ booking, onSaved }: { booking: Booking; onSaved: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  if (booking.advance) {
    const { amount, currency, reference, receivedOn } = booking.advance;
    return <p className="mt-2"><strong className="font-semibold text-ink">Advance {formatMoney(currency, amount)}</strong> on {formatDate(receivedOn)} · {reference}</p>;
  }
  if (!open) return <button type="button" className="link mt-2" onClick={() => setOpen(true)}>Write down an advance</button>;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => {
      await api(`/platform/bookings/${booking.id}/advance`, { method: 'POST', body });
      await onSaved();
    });
  }

  return (
    <form onSubmit={submit} className="mt-3 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Amount"><input name="amount" required inputMode="decimal" pattern="\d{1,10}(\.\d{1,2})?" className="control" /></Field>
      <Field label="Currency"><select name="currency" defaultValue={booking.country === 'IN' ? 'INR' : 'USD'} className="control">{['INR', 'USD', 'AED', 'SGD', 'GBP'].map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Received on"><input name="receivedOn" type="date" required max={today()} defaultValue={today()} className="control" /></Field>
      <Field label="Reference" hint="Bank or UPI number"><input name="reference" required minLength={3} maxLength={120} className="control" /></Field>
      <p className="text-[13px] text-muted sm:col-span-2 lg:col-span-4">This only records money you have already received. Check it: it cannot be changed here.</p>
      <div className="flex gap-3"><Button type="submit" tone="primary" busy={busy}>Save</Button><Button onClick={() => setOpen(false)}>Cancel</Button></div>
      {error && <div className="sm:col-span-2 lg:col-span-4"><Notice tone="error">{error}</Notice></div>}
    </form>
  );
}

function Row({ booking, onChanged }: { booking: Booking; onChanged: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const change = (status: string) => run(async () => {
    await api(`/platform/bookings/${booking.id}`, { method: 'POST', body: { status } });
    await onChanged();
  });

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <p><span className="name">{booking.businessName}</span> <span className="text-muted">· {KINDS[booking.industry] ?? booking.industry} · {booking.country}</span></p>
          <p className="break-words">
            {booking.personName} · <a href={`tel:${booking.phone}`} className="link">{booking.phone}</a>
            {booking.email && <> · <a href={`mailto:${booking.email}`} className="link">{booking.email}</a></>}
          </p>
          {booking.note && <p className="mt-1 whitespace-pre-wrap break-words">{booking.note}</p>}
          <p className="mt-1 text-[12.5px] text-muted">Asked on {formatDate(booking.bookedAt)}</p>
        </div>
        <label className="flex items-center gap-2">
          <span className="sr-only">Status of {booking.businessName}</span>
          <select value={booking.status} disabled={busy} onChange={(e) => void change(e.target.value)} className="control w-auto">
            {Object.entries(STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <Advance booking={booking} onSaved={onChanged} />
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

export default function Bookings() {
  const { data, error, reload } = useLoad(useCallback(() => api<Booking[]>('/platform/bookings'), []));
  const waiting = data?.filter((b) => b.status === 'new').length ?? 0;

  return (
    <>
      <PageHeader title="Bookings" note="Businesses that asked for the product from the home page." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <Panel title="Requests" note={waiting ? `${waiting} not yet contacted` : undefined}>
          {data.length === 0 ? <Empty>No request has come in yet.</Empty> : (
            <ul className="divide-y divide-line">{data.map((b) => <Row key={b.id} booking={b} onChanged={reload} />)}</ul>
          )}
        </Panel>
      )}
    </>
  );
}
