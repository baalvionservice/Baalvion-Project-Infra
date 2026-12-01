'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BFF } from '@/lib/auth/session';
import { safeNext } from '@/components/auth/auth-shell';
import { ErrorState, buttonClass } from '@/components/ui';

const PROBLEMS: Record<string, string> = {
  provider_denied: 'Google sign-in was not allowed.',
  provider_not_configured: 'Google sign-in is not set up yet.',
  mfa_required: 'This account uses two-step sign-in. Use your email and password.',
  account_disabled: 'This account is not active. Contact support.',
  oauth_email_unverified: 'Google has not verified that email address.',
};

// Shown only when the sign-in service has Google keys. The password never passes through us.
export function GoogleButton() {
  const [available, setAvailable] = useState(false);
  const [href, setHref] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  // Asked only where the sign-in service has been released with Google support.
  const released = process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === '1';

  useEffect(() => {
    if (!released) return;
    const query = new URLSearchParams(window.location.search);
    const code = query.get('oauth_error');
    if (code) setProblem(PROBLEMS[code] ?? 'Google sign-in did not finish. Please try again.');
    const next = query.get('next');
    setHref(`${BFF}/auth/oauth/google/start?${new URLSearchParams({ app: window.location.origin, returnTo: next ? safeNext(next) : '/dashboard' })}`);
    fetch(`${BFF}/auth/oauth-providers`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => setAvailable(Boolean(p?.google)))
      .catch(() => setAvailable(false));
  }, [released]);

  return (
    <>
      {problem && <div className="mb-4"><ErrorState title="Could not sign in" message={problem} /></div>}
      {available && (
        <div className="mb-5 space-y-2">
          {/* A full page load on purpose: the browser must leave for Google and come back. */}
          <a href={href} className={buttonClass('secondary', 'lg', 'w-full')}>Continue with Google</a>
          <p className="text-xs text-muted">By continuing you confirm you are 18 or older and agree to the <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>.</p>
          <p className="text-center text-xs text-muted">or use your email</p>
        </div>
      )}
    </>
  );
}
