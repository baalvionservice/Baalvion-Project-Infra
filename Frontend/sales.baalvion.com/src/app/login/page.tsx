'use client';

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
  const next = new URLSearchParams(window.location.search).get('next') ?? '/accounts';
  const target = new URL(next, window.location.origin);
  return target.origin === window.location.origin ? `${target.pathname}${target.search}` : '/accounts';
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
    <div className="min-h-screen lg:grid lg:grid-cols-[1fr_1.1fr]">
      <main className="flex flex-col justify-center px-6 py-16 sm:px-14">
        <div className="mx-auto w-full max-w-sm">
          <p className="font-display text-[17px] font-semibold text-ink">{PRODUCT}</p>
          <h1 className="mt-8 text-[30px] font-semibold tracking-[-0.015em]">{challenge ? 'Enter your code' : 'Sign in'}</h1>
          <p className="mt-2 text-muted">{challenge ? 'From your authenticator app.' : 'Use your Baalvion account.'}</p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            {challenge ? (
              <Field label="Six-digit code">
                <input key="code" name="code" inputMode="numeric" autoComplete="one-time-code" required className="control font-mono" />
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
      </main>
      <aside className="hidden border-l border-line bg-sand px-14 py-16 lg:flex lg:flex-col lg:justify-end">
        <p className="max-w-md font-display text-[40px] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">Every lead moves, or stops, by clear rules.</p>
        <ul className="mt-8 max-w-md divide-y divide-line border-y border-gold/50 text-body">
          <li className="py-3">Contact only with consent on record</li>
          <li className="py-3">Calling hours and retry limits applied automatically</li>
          <li className="py-3">One request to stop blocks further contact</li>
        </ul>
      </aside>
    </div>
  );
}
