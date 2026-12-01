'use client';

import { useReady } from '@/hooks/use-ready';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

type Type = 'membership' | 'contact' | 'service';

const field = 'mt-1 w-full border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:border-slate-900';

export function EnquiryForm({ type, topic }: { type: Type; topic?: string }) {
  const ready = useReady();
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const isMembership = type === 'membership';

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    setState('sending');
    setError('');
    try {
      const res = await fetch('/brand-bff/enquiries/public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          topic,
          name: text('name'),
          email: text('email'),
          channel_url: text('channel_url'),
          audience_size: text('audience_size') ? Number(text('audience_size')) : undefined,
          message: text('message'),
          consent: data.get('consent') === 'on',
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message);
      }
      setState('sent');
    } catch (err) {
      setError((err instanceof Error && err.message) || 'We could not send this. Please try again.');
      setState('idle');
    }
  }

  if (state === 'sent') {
    return (
      <p role="status" className="border-l-4 border-emerald-600 bg-emerald-50 p-5 text-slate-900">
        Thank you. We have received your {isMembership ? 'application' : 'message'}.
      </p>
    );
  }

  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4 text-sm font-medium text-slate-700">
      <label className="block">
        Your name
        <input name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} />
      </label>
      <label className="block">
        Email
        <input name="email" type="email" required maxLength={255} autoComplete="email" className={field} />
      </label>
      {isMembership && (
        <>
          <label className="block">
            Channel or profile link
            <input name="channel_url" type="url" required placeholder="https://" className={field} />
          </label>
          <label className="block">
            Followers or subscribers (optional)
            <input name="audience_size" type="number" min={0} className={field} />
          </label>
        </>
      )}
      <label className="block">
        {isMembership ? 'What do you want help with?' : 'Message'}
        <textarea name="message" rows={4} maxLength={2000} required={!isMembership} className={field} />
      </label>
      <label className="flex items-start gap-2 font-normal">
        <input name="consent" type="checkbox" required className="mt-1" />
        <span>
          Baalvion Media may store these details and contact me about this request. See the{' '}
          <Link href="/legal/privacy" className="underline">privacy policy</Link>.
        </span>
      </label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={!ready || state === 'sending'}
        className="bg-slate-950 px-6 py-3 font-semibold text-white hover:bg-primary disabled:opacity-60"
      >
        {state === 'sending' ? 'Sending…' : isMembership ? 'Send application' : 'Send message'}
      </button>
    </form>
  );
}
