'use client';

import Link from 'next/link';
import { useIdentity } from '@/lib/auth/identity';
import { bff } from '@/lib/auth/session';
import { Badge, Button, PageHeader, useToast } from '@/components/ui';
import { ThemeToggle } from '@/components/site/theme-toggle';
import { YourData } from '@/components/dashboard/your-data';
import { ModelPreferences } from '@/components/dashboard/model-preferences';

export default function SettingsPage() {
  const { email, me, signOut } = useIdentity();
  const toast = useToast();
  const resend = async () => {
    const r = await bff('/auth/resend-verification', {});
    toast(r.ok ? 'ok' : 'error', r.ok ? 'Verification email sent.' : r.message ?? 'Could not send the email.');
  };
  return (
    <>
      <PageHeader eyebrow="Settings" title="Account settings" />
      <div className="space-y-4">
        <section className="card p-6">
          <h2 className="heading text-base">Email</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span>{email}</span>
            {me?.emailVerified === true ? <Badge tone="ok">Verified</Badge> : me?.emailVerified === false ? <><Badge tone="warn">Not verified</Badge><Button variant="secondary" size="sm" onClick={resend}>Resend verification</Button></> : null}
          </div>
          <p className="mt-3 text-xs text-muted">Your sign-in is shared across Baalvion products and managed by the Baalvion identity service.</p>
        </section>
        <section className="card p-6">
          <h2 className="heading text-base">Password</h2>
          <p className="mt-2 text-sm text-muted">We will email you a secure link to choose a new password.</p>
          <Link href="/forgot-password" className="mt-3 inline-block text-sm text-accent underline-offset-4 hover:underline">Change password</Link>
        </section>
        <section className="card flex items-center justify-between p-6">
          <div><h2 className="heading text-base">Theme</h2><p className="mt-1 text-sm text-muted">Dark or light. Remembered on this device.</p></div>
          <ThemeToggle />
        </section>
        <ModelPreferences />
        <YourData />
        <section className="card flex items-center justify-between p-6">
          <div><h2 className="heading text-base">Sign out</h2><p className="mt-1 text-sm text-muted">End your session on this device.</p></div>
          <Button variant="outline" onClick={() => void signOut()}>Sign out</Button>
        </section>
      </div>
    </>
  );
}
