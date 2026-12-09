'use client';

import { useReady } from '@/hooks/use-ready';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { AuthCard, authPost } from '@/components/media/AuthCard';
import { action, field } from '@/components/media/dashboard';

export default function ResetPasswordPage() {
  const ready = useReady();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token'));
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (data.get('password') !== data.get('again')) return setError('The two passwords are not the same.');
    setBusy(true);
    setError('');
    try {
      await authPost('reset-password', { token, newPassword: data.get('password') });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Choose a new password">
      {done && <p role="status">Your password has been changed. You can now sign in.</p>}
      {token === null && (
        <p>
          This link is incomplete. <Link href="/auth/forgot-password" className="underline">Ask for a new one</Link>.
        </p>
      )}
      {token && !done && (
        <form method="post" onSubmit={onSubmit} className="space-y-4 font-medium">
          <label className="block">New password<input name="password" type="password" required minLength={8} autoComplete="new-password" className={field} /></label>
          <label className="block">Same password again<input name="again" type="password" required minLength={8} autoComplete="new-password" className={field} /></label>
          {error && (
            <p role="alert" className="text-red-700">
              {error} <Link href="/auth/forgot-password" className="underline">Ask for a new link</Link>.
            </p>
          )}
          <button disabled={!ready || busy} className={`${action} w-full disabled:opacity-60`}>Change password</button>
        </form>
      )}
    </AuthCard>
  );
}
