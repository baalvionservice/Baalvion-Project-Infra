'use client';

import { useEffect, useState } from 'react';
import { safeNext } from '@/lib/safe-next';

// Off until Google has approved the YouTube permissions: before that, connecting shows an "unverified app" warning.
const YOUTUBE_SIGNIN = process.env.NEXT_PUBLIC_YOUTUBE_SIGNIN === 'true';

const PROBLEMS: Record<string, string> = {
  provider_denied: 'Google sign-in was not allowed.',
  provider_not_configured: 'Google sign-in is not set up yet.',
  mfa_required: 'This account uses two-step sign-in. Use your email and password instead.',
  account_disabled: 'This account is not active. Please contact us.',
  oauth_email_unverified: 'Google has not verified that email address.',
};

/**
 * "Continue with Google". Shown only when the sign-in service has Google keys, so a site never offers a button that cannot work.
 * It is a full page load on purpose: the browser leaves for Google and comes back, and the service sets the session cookie on return.
 */
export function GoogleButton({ onAvailability }: { onAvailability?: (available: boolean) => void }) {
  const [available, setAvailable] = useState(false);
  const [href, setHref] = useState('');
  const [appleHref, setAppleHref] = useState('');
  const [youtubeHref, setYoutubeHref] = useState('');
  const [apple, setApple] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const code = query.get('oauth_error');
    if (code) setProblem(PROBLEMS[code] ?? 'Google sign-in did not finish. Please try again.');
    const returnTo = safeNext(query.get('next') ?? '/dashboard');
    setHref(`/auth-bff/auth/oauth/google/start?${new URLSearchParams({ app: window.location.origin, returnTo })}`);
    // The same Google sign-in, landing on the channel page, where what is read is explained above the Connect button.
    setYoutubeHref(`/auth-bff/auth/oauth/google/start?${new URLSearchParams({ app: window.location.origin, returnTo: '/channels' })}`);
    // The sign-in service holds keys per site, so it has to be told which site is asking.
    setAppleHref(`/auth-bff/auth/oauth/apple/start?${new URLSearchParams({ app: window.location.origin, returnTo })}`);
    fetch(`/auth-bff/oauth-providers?${new URLSearchParams({ app: window.location.origin })}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null), () => null)
      .then((body) => {
        const flags = body?.data ?? body ?? {};
        // Apple shows only once the sign-in service has Apple keys for this site.
        setApple(Boolean(flags.apple));
        return Boolean(flags.google);
      })
      .then((yes) => { setAvailable(yes); onAvailability?.(yes); });
  }, [onAvailability]);

  return (
    <>
      {problem && <p role="alert" style={{ color: 'var(--bad)', marginTop: 14, fontSize: 15 }}>{problem}</p>}
      {apple && (
        <div style={{ marginTop: 22 }}>
          <a href={appleHref} className="btn btn-lg" style={{ width: '100%' }}>Continue with Apple</a>
        </div>
      )}
      {available && YOUTUBE_SIGNIN && (
        <div style={{ marginTop: apple ? 12 : 22 }}>
          <a href={youtubeHref} className="btn btn-lg" style={{ width: '100%' }}>Continue with YouTube</a>
        </div>
      )}
      {available && (
        <div style={{ marginTop: apple || YOUTUBE_SIGNIN ? 12 : 22 }}>
          <a href={href} className="btn btn-lg" style={{ width: '100%' }}>Continue with Google</a>
        </div>
      )}
    </>
  );
}
