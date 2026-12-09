'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, Notice } from '@/components/ui';
import { authPost } from '@/lib/authApi';
import { PRODUCT } from '@/lib/text';
import { useAction } from '@/lib/useLoad';

export default function VerifyEmailPage() {
  const { busy, error, run } = useAction();
  const [token, setToken] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => setToken(new URLSearchParams(window.location.search).get('token') ?? ''), []);

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="panel w-full max-w-md space-y-4 p-7">
        <h1 className="text-[24px]">Confirm your email</h1>
        {token === '' && <Notice tone="warn">Open the link in the email we sent you.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        {done ? <Notice>Your email is confirmed. <Link className="link" href="/login">Sign in to {PRODUCT}</Link>.</Notice>
          : token && <Button tone="primary" busy={busy} onClick={() => void run(async () => { await authPost('verify-email', { token }); setDone(true); })}>Confirm my email</Button>}
      </div>
    </main>
  );
}
