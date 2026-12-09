'use client';

import { useState } from 'react';
import { Button, Field, Notice } from '@/components/ui';
import { BOOKING_COUNTRIES, BUSINESS_KINDS } from '@/lib/markets';

interface Problem {
  message: string;
  details?: { field: string }[];
}

const LABELS: Record<string, string> = { businessName: 'business name', personName: 'your name', phone: 'phone number', email: 'email', note: 'message' };

function explain(problem: Problem | undefined) {
  const fields = problem?.details?.map((d) => LABELS[d.field]).filter(Boolean);
  if (fields?.length) return `Please check: ${fields.join(', ')}. Outside India, start the phone number with + and the country code.`;
  return problem?.message ?? 'Something went wrong. Please try again.';
}

export function BookingForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/book-bff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: text('businessName'), personName: text('personName'), industry: text('industry'),
          country: text('country'), phone: text('phone'), email: text('email'), note: text('note'),
          agreed: form.get('agreed') === 'on',
        }),
      });
      const payload = await response.json().catch(() => null);
      if (response.ok && payload?.success) setDone(true);
      else setError(explain(payload?.error));
    } catch {
      setError('Could not reach us. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Notice>
        <strong className="font-semibold text-ink">Thank you, your request is in.</strong> Someone from Baalvion will call you.
        You have not paid anything.
      </Notice>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label="Business name"><input name="businessName" required minLength={2} maxLength={160} autoComplete="organization" className="control" /></Field>
      <Field label="Your name"><input name="personName" required minLength={2} maxLength={120} autoComplete="name" className="control" /></Field>
      <Field label="Kind of business">
        <select name="industry" required defaultValue="" className="control">
          <option value="" disabled>Choose one</option>
          {BUSINESS_KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      <Field label="Country">
        <select name="country" defaultValue="IN" className="control">
          {BOOKING_COUNTRIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      <Field label="Phone number" hint="Outside India, start with + and the country code"><input name="phone" type="tel" required minLength={6} maxLength={32} autoComplete="tel" className="control" /></Field>
      <Field label="Email (if you like)"><input name="email" type="email" maxLength={254} autoComplete="email" className="control" /></Field>
      <div className="sm:col-span-2">
        <Field label="What takes most of your time on the phone? (if you like)"><textarea name="note" rows={3} maxLength={1000} className="control py-2" /></Field>
      </div>
      <label className="flex items-start gap-3 sm:col-span-2">
        <input name="agreed" type="checkbox" required className="mt-1 h-4 w-4 shrink-0" />
        <span>Baalvion may phone or email me about this request. These details are used for nothing else.</span>
      </label>
      {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
      <div className="sm:col-span-2">
        <Button type="submit" tone="primary" busy={busy} className="w-full sm:w-auto">Send my booking request</Button>
        <p className="mt-2 text-[12.5px] text-muted">No payment is taken on this page.</p>
      </div>
    </form>
  );
}
