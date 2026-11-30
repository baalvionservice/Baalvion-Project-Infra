'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { safeNext } from '@/components/auth/auth-shell';
import { Button, ErrorState, Field, Input } from '@/components/ui';
import { bff, session } from '@/lib/auth/session';
import { useIdentity } from '@/lib/auth/identity';

export function RegisterForm() {
  const router = useRouter();
  const { refresh } = useIdentity();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email'));
    const password = String(f.get('password'));
    setError(null);
    setFieldErrors({});
    if (password.length < 12) return setFieldErrors({ password: 'Use at least 12 characters.' });
    if (password !== String(f.get('confirm'))) return setFieldErrors({ confirm: 'Those passwords do not match.' });
    if (!f.get('terms')) return setFieldErrors({ terms: 'Please confirm you are 18 or older and accept the Terms to continue.' });

    setBusy(true);
    const r = await bff('/auth/register', { email, password, fullName: String(f.get('name') || '') || undefined });
    if (!r.ok) {
      setError(r.message ?? 'We could not create that account. Please try again.');
      setBusy(false);
      return;
    }
    await session.login(email, password).catch(() => undefined);
    await refresh(true);
    // Read here rather than with useSearchParams, so the page stays static.
    const next = new URLSearchParams(window.location.search).get('next');
    router.push(next ? safeNext(next) : '/dashboard?welcome=1');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field label="Name (optional)" htmlFor="name"><Input id="name" name="name" autoComplete="name" maxLength={120} /></Field>
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Password" htmlFor="password" hint="At least 12 characters." error={fieldErrors.password}><Input id="password" name="password" type="password" autoComplete="new-password" required /></Field>
      <Field label="Confirm password" htmlFor="confirm" error={fieldErrors.confirm}><Input id="confirm" name="confirm" type="password" autoComplete="new-password" required /></Field>
      <label className="flex items-start gap-2.5 text-sm text-muted">
        <input type="checkbox" name="terms" className="mt-0.5 h-4 w-4 accent-[hsl(var(--accent))]" />
        <span>I am 18 or older and agree to the <Link href="/terms" className="text-foreground underline underline-offset-2">Terms of Service</Link> and <Link href="/privacy" className="text-foreground underline underline-offset-2">Privacy Policy</Link>.</span>
      </label>
      {fieldErrors.terms && <p className="text-xs text-danger">{fieldErrors.terms}</p>}
      {error && <ErrorState title="Account not created" message={error} />}
      <Button type="submit" loading={busy} className="w-full" size="lg">Create account</Button>
    </form>
  );
}
