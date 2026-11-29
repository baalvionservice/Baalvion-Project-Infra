'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button, Field, Input } from '@/components/ui';
import { bff } from '@/lib/auth/session';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    await bff('/auth/forgot-password', { email: String(new FormData(e.currentTarget).get('email')) });
    // Same answer whether or not the address exists, so the form cannot be used to probe for accounts.
    setSent(true);
    setBusy(false);
  }

  return (
    <AuthShell title="Reset your password" subtitle="We will email you a link to choose a new one." footer={<Link href="/login" className="text-foreground underline-offset-4 hover:underline">Back to sign in</Link>}>
      {sent ? (
        <div className="card flex gap-3 p-5 text-sm"><CheckCircle2 className="h-5 w-5 shrink-0 text-ok" aria-hidden /><p>If an account exists for that address, a reset link is on its way. It expires after a short time.</p></div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
          <Button type="submit" loading={busy} className="w-full" size="lg">Send reset link</Button>
        </form>
      )}
    </AuthShell>
  );
}
