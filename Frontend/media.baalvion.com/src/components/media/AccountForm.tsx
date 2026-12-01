'use client';

import { useReady } from '@/hooks/use-ready';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { action, authCard, field } from '@/components/media/dashboard';
import { useAuth } from '@/contexts/AuthContext';
import { baalvion } from '@/lib/baalvion';

/** Only paths on this site may be used as a destination after sign-in. */
const destination = (fallback: string) => {
  const wanted = new URLSearchParams(window.location.search).get('redirect') ?? '';
  return /^\/(?![/\\])/.test(wanted) ? wanted : fallback;
};

const recordConsent = async () => {
  const { data } = await baalvion.get('/media/account/consent');
  if (!data.data.accepted) await baalvion.post('/media/account/consent', { version: data.data.version });
};

export function AccountForm({ mode, title, intro, next }: { mode: 'login' | 'signup'; title: string; intro: string; next: string }) {
  const ready = useReady();
  const { loginWithEmail, register } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '');
    setBusy(true);
    setError('');
    try {
      if (signup) {
        await register(text('email'), text('password'), text('name'));
        // Record the box just ticked, so the dashboard does not ask again. If this fails, it asks.
        await recordConsent().catch(() => undefined);
      } else await loginWithEmail(text('email'), text('password'));
      // A full load, so no "please sign in" redirect cached before signing in is replayed.
      window.location.assign(destination(next));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  return (
    <main id="main-content" className="min-h-[75vh] bg-[#f4f3f7] px-4 py-16 text-slate-900">
      <div className="mx-auto max-w-md space-y-4">
        <h1 className="text-4xl">{title}</h1>
        <p className="text-slate-600">{intro}</p>
        <form method="post" onSubmit={onSubmit} className={`${authCard} space-y-4 text-sm font-medium`}>
          {signup && (
            <label className="block">Your name<input name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} /></label>
          )}
          <label className="block">Email<input name="email" type="email" required autoComplete="email" className={field} /></label>
          <label className="block">
            Password
            <input name="password" type="password" required minLength={signup ? 8 : 1} autoComplete={signup ? 'new-password' : 'current-password'} className={field} />
          </label>
          {signup && (
            <label className="flex items-start gap-2 font-normal">
              <input type="checkbox" required className="mt-1" />
              <span>I accept the <Link href="/legal/terms" className="underline">terms</Link> and <Link href="/legal/privacy" className="underline">privacy policy</Link>.</span>
            </label>
          )}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <button disabled={!ready || busy} className={`${action} w-full disabled:opacity-60`}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button>
        </form>
        <p className="text-sm text-slate-600">
          {signup ? (
            <>Already have an account? <Link href="/auth/login" className="underline">Sign in</Link></>
          ) : (
            <>
              <Link href="/auth/forgot-password" className="underline">Forgot your password?</Link>
              <br />
              New here? <Link href="/auth/signup" className="underline">Create an account</Link>
            </>
          )}
        </p>
      </div>
    </main>
  );
}
