'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Field, Notice } from './ui';
import { BASE_PATH } from '@/lib/session';
import { useAction } from '@/lib/useLoad';

interface Props {
  /** Set on a business's own form: the visitor leaves an email and agrees to be contacted. */
  business?: { key: string; name: string; color: string | null };
  address?: string;
  label?: string;
  /** The large, single-line form used at the top of the home page. */
  variant?: 'hero';
}

export function CheckForm({ business, address, label = 'Check this page', variant }: Props) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [report, setReport] = useState<string | null>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      url: address ?? String(form.get('url') ?? '').trim(),
      ...(business ? { widgetKey: business.key, email: String(form.get('email') ?? '').trim(), consent: form.get('consent') === 'on' } : {}),
    };
    void run(async () => {
      const response = await fetch(`${BASE_PATH}/public-api/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error?.details?.[0]?.message ?? payload?.error?.message ?? 'Something went wrong. Try again.');
      const target = `/report/${payload.data.id}`;
      // Inside someone's website the report opens in its own tab, from a link the visitor presses.
      if (business) setReport(`${BASE_PATH}${target}`);
      else router.push(target);
    });
  }

  if (variant === 'hero') {
    return (
      <form onSubmit={submit} className="w-full">
        <div className="flex flex-col gap-2 rounded-2xl bg-white p-2 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.6)] sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Website address</span>
            <input name="url" required minLength={4} maxLength={300} placeholder="Page address, e.g. example.com" autoComplete="url" inputMode="url"
              className="h-14 w-full rounded-xl border-0 bg-transparent px-4 text-[17px] text-ink outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent" />
          </label>
          <button type="submit" disabled={busy} aria-busy={busy || undefined}
            className="h-14 rounded-xl bg-accent px-8 text-[16px] font-semibold text-white transition-colors hover:bg-deep disabled:opacity-60">{busy ? 'Reading…' : 'Check it free'}</button>
        </div>
        {error && <p role="alert" className="mt-3 rounded-lg bg-white/10 px-4 py-2 text-[14px] text-[#ffd6d6]">{error}</p>}
        {busy && <p role="status" className="mt-3 text-[14px] text-white/80">Reading the page. This can take up to half a minute.</p>}
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!address && <Field label="Website address"><input name="url" required minLength={4} maxLength={300} placeholder="example.com" className="control" /></Field>}
      {business && (
        <>
          <Field label="Your email"><input name="email" type="email" required maxLength={254} className="control" /></Field>
          <label className="flex items-start gap-2 text-[13px]">
            <input name="consent" type="checkbox" required className="mt-1" />
            <span>{business.name} may receive my email and this result, and contact me about it.</span>
          </label>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {report && <Notice>Your report is ready. <a className="link" href={report} target="_blank" rel="noreferrer">Open the report</a></Notice>}
      <Button type="submit" tone="primary" busy={busy}
        style={business?.color ? { backgroundColor: business.color, borderColor: business.color } : undefined}>{label}</Button>
      {busy && <p role="status" className="text-muted">Reading the page. This can take up to half a minute.</p>}
    </form>
  );
}
