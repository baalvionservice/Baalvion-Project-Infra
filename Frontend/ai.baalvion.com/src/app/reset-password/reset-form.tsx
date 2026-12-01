'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { Button, ErrorState, Field, Input } from '@/components/ui';
import { bff } from '@/lib/auth/session';

export function ResetForm() {
  const token = useSearchParams().get('token');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token) return <ErrorState title="Link incomplete" message="This reset link is missing its token. Request a new one from the forgotten password page." action={<Link href="/forgot-password" className="text-foreground underline">Request a new link</Link>} />;
  if (done) return <div className="card flex gap-3 p-5 text-sm"><CheckCircle2 className="h-5 w-5 shrink-0 text-ok" aria-hidden /><p>Your password has been changed. <Link href="/login" className="text-foreground underline">Sign in</Link> with the new one.</p></div>;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const pw = String(f.get('password'));
    if (pw.length < 12) return setError('Use at least 12 characters.');
    if (pw !== String(f.get('confirm'))) return setError('Those passwords do not match.');
    setBusy(true);
    setError(null);
    const r = await bff('/auth/reset-password', { token, newPassword: pw });
    setBusy(false);
    if (!r.ok) return setError(r.message ?? 'This link has expired or was already used. Request a new one.');
    setDone(true);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="New password" htmlFor="password" hint="At least 12 characters."><Input id="password" name="password" type="password" autoComplete="new-password" required /></Field>
      <Field label="Confirm new password" htmlFor="confirm"><Input id="confirm" name="confirm" type="password" autoComplete="new-password" required /></Field>
      {error && <ErrorState title="Password not changed" message={error} />}
      <Button type="submit" loading={busy} className="w-full" size="lg">Set new password</Button>
    </form>
  );
}
