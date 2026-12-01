'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, ErrorState, Field, Input } from '@/components/ui';
import { session } from '@/lib/auth/session';
import { useIdentity } from '@/lib/auth/identity';
import { safeNext } from '@/components/auth/auth-shell';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh } = useIdentity();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await session.login(String(f.get('email')), String(f.get('password')));
      await refresh(true);
      router.push(safeNext(params.get('next')));
      router.refresh();
    } catch (err) {
      const status = (err as { status?: number }).status;
      setError(status === 401 || status === 400 ? 'That email and password do not match an account.' : status === 429 ? 'Too many attempts. Wait a minute and try again.' : 'Sign-in is unavailable right now. Please try again.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
      {error && <ErrorState title="Could not sign in" message={error} />}
      <Button type="submit" loading={busy} className="w-full" size="lg">Sign in</Button>
    </form>
  );
}
