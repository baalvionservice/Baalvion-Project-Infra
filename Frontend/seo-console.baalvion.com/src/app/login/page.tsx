'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, Field, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { BFF, session } from '@/lib/session';
import { PRODUCT } from '@/lib/text';
import { useAction } from '@/lib/useLoad';
// Only ever returns a path on this site. Resolving first matters: browsers drop tabs and
// newlines from an address, so a string check alone can be talked into leaving the site.
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get('next') ?? '/';
  const target = new URL(next, window.location.origin);
  return target.origin === window.location.origin ? `${target.pathname}${target.search}` : '/';
}

async function sendCode(challengeToken: string, code: string) {
  const response = await fetch(`${BFF}/auth/mfa-challenge`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeToken, code }),
  });
  if (!response.ok) throw new Error('That code was not accepted.');
}

export default function LoginPage() {
  const router = useRouter();
  const { status, refresh } = useAuth();
  const { busy, error, run } = useAction();
  const [challenge, setChallenge] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'signed-in') router.replace(nextPath());
  }, [status, router]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      if (challenge) {
        await sendCode(challenge, String(form.get('code')).trim());
      } else {
        let result: { mfaRequired?: boolean; mfaEnrollmentRequired?: boolean; challengeToken?: string };
        try {
          result = (await session.login(String(form.get('email')), String(form.get('password')))) as typeof result;
        } catch (err) {
          const code = (err as { status?: number }).status;
          if (code === 401 || code === 400) throw new Error('That email and password do not match an account.');
          if (code === 429) throw new Error('Too many attempts. Wait a minute and try again.');
          throw new Error('Sign-in is unavailable right now. Try again shortly.');
        }
        if (result.mfaEnrollmentRequired) throw new Error('Set up two-step sign-in at auth.baalvion.com first, then come back.');
        if (result.mfaRequired && result.challengeToken) {
          setChallenge(result.challengeToken);
          return;
        }
      }
      if (!(await refresh())) throw new Error('Sign-in did not complete. Try again.');
    });
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-16">
      <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-lg bg-accent font-display text-[28px] text-[#e6c98d]">B</span>
      <p className="mt-4 font-display text-[22px] text-ink">{PRODUCT}</p>
      <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-warn">{process.env.NEXT_PUBLIC_SIGNUP_OPEN === 'true' ? 'Beta' : 'Beta · admin sign-in'}</p>
      <div className="panel relative mt-8 w-full max-w-sm p-7">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-accent" />
        <h1 className="text-[28px]">{challenge ? 'Enter your code' : 'Sign in'}</h1>
        <p className="mt-1 text-muted">{challenge ? 'From your authenticator app.' : 'With your Baalvion account.'}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {challenge ? (
            <Field label="Six-digit code">
              <input key="code" name="code" inputMode="numeric" autoComplete="one-time-code" required className="control" />
            </Field>
          ) : (
            <>
              <Field label="Email"><input name="email" type="email" autoComplete="email" required className="control" /></Field>
              <Field label="Password"><input name="password" type="password" autoComplete="current-password" required className="control" /></Field>
            </>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" tone="primary" busy={busy} className="w-full">{challenge ? 'Confirm' : 'Sign in'}</Button>
        </form>
      </div>
      <p className="mt-6 max-w-sm text-center text-[12.5px] text-muted">
        {process.env.NEXT_PUBLIC_SIGNUP_OPEN === 'true'
          ? <>New here? <Link className="link" href="/signup">Create an account</Link></>
          : 'Beta version. Only administrators can see this console.'}
      </p>
    </main>
  );
}
