'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useField } from '@/components/field/data';
import { fromInput } from '@/components/field/pipeline';
import { Button, Field, Notice, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import type { Customer } from '@/lib/types';
import { useAction } from '@/lib/useLoad';

export default function AddVisit() {
  const { options } = useField();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [country, setCountry] = useState('IN');
  const code = options.countries.find((c) => c.id === country)?.callingCode;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    void run(async () => {
      const made = await api<Customer>('/sales/customers', {
        method: 'POST',
        body: {
          businessName: text('businessName'),
          industry: text('industry'),
          contactName: text('contactName'),
          contactPhone: text('contactPhone') || undefined,
          country,
          area: text('area'),
          notes: text('notes') || undefined,
          status: text('status'),
          nextVisitAt: fromInput(text('nextVisit')) ?? undefined,
        },
      });
      router.push(`/sales/businesses/${made.id}`);
    });
  }

  return (
    <>
      <PageHeader title="Add a visit" note="Write it down while you are still there." />
      <form onSubmit={submit} className="panel grid max-w-2xl gap-5 p-5 sm:grid-cols-2 sm:p-6">
        <Field label="Business name"><input name="businessName" required minLength={2} maxLength={120} className="control" /></Field>
        <Field label="Kind of business">
          <select name="industry" className="control">{options.industries.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select>
        </Field>
        <Field label="Person you met"><input name="contactName" required minLength={2} maxLength={120} className="control" /></Field>
        <Field label="Their phone" hint={country === 'IN' ? 'Optional' : `Optional. Start with +${code}`}><input name="contactPhone" type="tel" maxLength={30} className="control" /></Field>
        <Field label="Country">
          <select value={country} onChange={(e) => setCountry(e.target.value)} className="control">{options.countries.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
        </Field>
        <Field label="Area or city"><input name="area" required minLength={2} maxLength={80} className="control" /></Field>
        <Field label="How did it go?">
          <select name="status" className="control">
            <option value="visited">Visited</option>
            <option value="interested">Interested</option>
            <option value="not_interested">Not interested</option>
          </select>
        </Field>
        <Field label="Next visit" hint="Optional"><input name="nextVisit" type="datetime-local" className="control" /></Field>
        <div className="sm:col-span-2"><Field label="Notes"><textarea name="notes" maxLength={2000} rows={3} className="control py-2" /></Field></div>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <div className="sm:col-span-2"><Button type="submit" tone="primary" busy={busy} className="w-full sm:w-auto">Save visit</Button></div>
      </form>
    </>
  );
}
