'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Field, Notice } from '@/components/ui';
import { useAction, useLoad } from '@/lib/useLoad';

interface About {
  business: string;
  consentText: string;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: 'no-store' }).catch(() => null);
  const payload = await response?.json().catch(() => null);
  if (response?.ok && payload?.success) return payload.data as T;
  throw new Error(payload?.error?.message ?? 'We could not reach the server. Please try again.');
}

export function EnquiryForm({ address }: { address: string }) {
  const url = `/hooks/enquiry/${address}`;
  const about = useLoad(useCallback(() => call<About>(url), [url]));
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);

  function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    void run(() => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })).then(setSent);
  }

  if (about.error) return <Notice tone="error">{about.error}</Notice>;
  if (!about.data) return <Loading />;
  const { business, consentText } = about.data;

  return (
    <>
      <h1 className="break-words text-[30px] leading-tight">{business}</h1>
      <span aria-hidden="true" className="mt-3 block h-[2px] w-12 bg-gold" />
      {sent ? (
        <div className="mt-6"><Notice>Thank you. Your enquiry has reached {business}.</Notice></div>
      ) : (
        <form onSubmit={send} className="panel mt-6 space-y-4 p-5">
          <Field label="Your name"><input name="name" required minLength={2} maxLength={160} autoComplete="name" className="control" /></Field>
          <Field label="Phone number" hint="With the country code if you are abroad"><input name="phone" type="tel" required minLength={6} maxLength={32} autoComplete="tel" className="control" /></Field>
          <Field label="Email (optional)"><input name="email" type="email" maxLength={254} autoComplete="email" className="control" /></Field>
          <Field label="How can we help?"><textarea name="message" rows={4} maxLength={1000} className="control py-2" /></Field>
          {consentText && (
            <label className="flex items-start gap-3">
              <input type="checkbox" name="consent" value="yes" className="mt-1 h-4 w-4 accent-[rgb(var(--accent))]" />
              <span className="break-words">{consentText}</span>
            </label>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" tone="primary" busy={busy} className="w-full">Send enquiry</Button>
          <p className="text-[12.5px] text-muted">What you write here goes to {business}.</p>
        </form>
      )}
    </>
  );
}
