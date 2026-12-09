'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, Field, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { BFF, session } from '@/lib/session';
import { PRODUCT } from '@/lib/text';
import { useAction } from '@/lib/useLoad';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The business a team's own sign-in link is for, when the link names one. */
function businessId(): string | null {
  const id = new URLSearchParams(window.location.search).get('b');
  return id && UUID.test(id) ? id : null;
}

// Only ever returns a path on this site. Resolving first matters: browsers drop tabs and
// newlines from an address, so a string check alone can be talked into leaving the site.
function nextPath(): string {
  const own = businessId();
  const fallback = own ? `/w/${own}` : '/accounts';
  const next = new URLSearchParams(window.location.search).get('next') ?? fallback;
  const target = new URL(next, window.location.origin);
  return target.origin === window.location.origin ? `${target.pathname}${target.search}` : fallback;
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
  // undefined while the name is being looked up, null when there is none.
  const [business, setBusiness] = useState<string | null | undefined>(() => (typeof window === 'undefined' || !businessId() ? null : undefined));

  useEffect(() => {
    const id = businessId();
    if (!id) return undefined;
    const lookup = new AbortController();
    void fetch(`/brand-bff/${id}`, { signal: lookup.signal }).then((r) => r.json()).then((b: { data?: { name?: string | null } }) => setBusiness(b.data?.name ?? null)).catch(() => setBusiness(null));
    return () => lookup.abort();
  }, []);

  useEffect(() => {
    if (status !== 'signed-in') return;
    const own = businessId();
    const explicit = new URLSearchParams(window.location.search).has('next');
    if (!own || explicit) return router.replace(nextPath());
    // Someone already signed in goes to this business only if they belong to it.
    void api<{ id: string }[]>('/workspaces').then((mine) => router.replace(mine.some((w) => w.id === own) ? nextPath() : '/accounts')).catch(() => router.replace('/accounts'));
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
    <main className="net grid min-h-screen items-center gap-10 px-6 py-12 sm:px-[7vw] lg:grid-cols-[1.1fr_0.9fr]">
      <section className="max-w-xl">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-md bg-accent font-display text-[21px] text-[#04120b]">B</span>
          <span className="leading-tight">
            <span className="block font-display text-[19px] text-ink">{PRODUCT}</span>
            <span className="block text-[10.5px] font-semibold uppercase tracking-[0.22em] text-muted">Baalvion Industries</span>
          </span>
        </div>
        <p className="mt-12 flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.2em] text-accent">
          <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-accent shadow-[0_0_0_4px_rgb(var(--accent)/0.15)]" />{business ? 'Your team' : 'Your account'}
        </p>
        <h1 className={`mt-4 break-words text-[40px] font-semibold leading-[1.08] tracking-[-0.02em] sm:text-[50px] ${business === undefined ? 'invisible' : ''}`}>
          {business ? <>Welcome to <span className="text-accent">{business}</span></> : <>Every lead moves, or stops, by <span className="text-accent">clear rules</span></>}
        </h1>
        <span aria-hidden="true" className="my-6 block h-[3px] w-14 bg-accent" />
        <ul className="max-w-md divide-y divide-line border-y border-line text-body">
          <li className="py-3">Contact only with consent on record</li>
          <li className="py-3">Calling hours and retry limits applied automatically</li>
          <li className="py-3">One request to stop blocks further contact</li>
        </ul>
      </section>
      <div className="panel relative w-full max-w-md justify-self-center p-7 lg:justify-self-end">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-accent" />
        <p className="flex justify-between text-[10px] font-bold uppercase tracking-[0.18em] text-muted"><span>Sign in</span><span>HTTPS</span></p>
        <h2 className="mt-3 break-words text-[26px]">{challenge ? 'Enter your code' : business ? `Sign in to ${business}` : 'Sign in'}</h2>
        <p className="mt-1 text-muted">{challenge ? 'From your authenticator app.' : 'Use your Baalvion account.'}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {challenge ? (
            <Field label="Six-digit code">
              <input key="code" name="code" inputMode="numeric" autoComplete="one-time-code" required className="control font-mono" />
            </Field>
          ) : (
            <>
              <Field label="Email"><input name="email" type="email" autoComplete="email" required placeholder="you@yourcompany.com" className="control" /></Field>
              <Field label="Password"><input name="password" type="password" autoComplete="current-password" required className="control" /></Field>
            </>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" tone="primary" busy={busy} className="w-full tracking-[0.16em]">{challenge ? 'CONFIRM' : 'SIGN IN →'}</Button>
        </form>
        <p className="mt-6 flex justify-between border-t border-line pt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted"><span>Two-step sign-in supported</span><span>Baalvion account</span></p>
      </div>
    </main>
  );
}
