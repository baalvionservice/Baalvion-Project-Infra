'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AuthShell, EyeIcon, KeyIcon, LockIcon, MailIcon, ShieldIcon } from '@/components/auth/authShell';
import { useAuth } from '@/lib/auth';
import { BFF, session } from '@/lib/session';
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
  const [show, setShow] = useState(false);
  const open = process.env.NEXT_PUBLIC_SIGNUP_OPEN === 'true';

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
    <AuthShell>
      <div className="rk-card">
        <div className="rk-row">
          <span className="rk-eyebrow"><span className="rk-live" />Secure sign-in</span>
          <span className="rk-eyebrow rk-muted"><ShieldIcon />RS256</span>
        </div>
        <h1 className="rk-h1">{challenge ? 'Enter your code' : 'Sign in to RankDesk'}</h1>
        <p className="rk-sub">{challenge ? 'The six-digit code from your authenticator app.' : open ? 'With your Baalvion account.' : 'Beta: for Baalvion administrators. Use your Baalvion account.'}</p>
        {/* method=post so a submit before the page is ready sends a body, not the password in the address. */}
        <form method="post" onSubmit={submit} className="rk-form">
          {challenge ? (
            <div>
              <label htmlFor="code" className="rk-label">Six-digit code</label>
              <div className="rk-wrap"><KeyIcon /><input key="code" id="code" name="code" className="rk-input" inputMode="numeric" autoComplete="one-time-code" required placeholder="000000" /></div>
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="email" className="rk-label">Work email</label>
                <div className="rk-wrap"><MailIcon /><input id="email" name="email" type="email" className="rk-input" autoComplete="email" required placeholder="you@baalvion.com" /></div>
              </div>
              <div>
                <div className="rk-row"><label htmlFor="password" className="rk-label">Password</label><Link href="/forgot-password" className="rk-link" style={{ marginBottom: 7 }}>Forgot password?</Link></div>
                <div className="rk-wrap">
                  <LockIcon />
                  <input id="password" name="password" type={show ? 'text' : 'password'} className="rk-input" autoComplete="current-password" required placeholder="••••••••••••" />
                  <button type="button" className="rk-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}><EyeIcon off={show} /></button>
                </div>
              </div>
            </>
          )}
          {error && <p role="alert" className="rk-alert">{error}</p>}
          <button type="submit" disabled={busy} aria-busy={busy || undefined} className={`rk-btn ${busy ? 'rk-scan' : ''}`}>{busy ? 'Authenticating' : challenge ? 'Confirm' : 'Sign in'}</button>
        </form>
        <div className="rk-trust"><span>Encrypted session</span><span>One identity, every console</span></div>
        {open && !challenge && <p className="rk-aside-note">New here? <Link href="/signup" className="rk-link">Create an account</Link></p>}
      </div>
    </AuthShell>
  );
}
