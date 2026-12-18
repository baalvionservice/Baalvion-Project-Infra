'use client';

import { useState } from 'react';
import { verifyEmail, type ApiError } from '@/lib/api';

/**
 * Email confirmation opened from the sign-up message. It waits for a click so that a mail scanner
 * following the link cannot use up the one-time token.
 */
export function VerifyEmail({ brandName, tagline, token, next }: { brandName: string; tagline: string; token: string | null; next: { href: string; label: string } }) {
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function confirm() {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      await verifyEmail({ token });
      setDone(true);
    } catch (err) {
      setError((err as ApiError).message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card" aria-live="polite">
      <header className="brand">
        <span className="brand__mark">
          {brandName}
          <span className="brand__dot" aria-hidden />
        </span>
        <span className="brand__tagline">{tagline}</span>
      </header>

      {done ? (
        <div className="step">
          <h1 className="h1">Email confirmed</h1>
          <p className="sub">Your email address is verified.</p>
          <a className="btn" href={next.href}>{next.label}</a>
        </div>
      ) : !token ? (
        <div className="step">
          <h1 className="h1">This link is incomplete</h1>
          <p className="sub">Open the link from your email again, or ask the site you signed up on to send a new one.</p>
        </div>
      ) : (
        <div className="step">
          <h1 className="h1">Confirm your email</h1>
          <p className="sub">One click finishes setting up your account.</p>
          {error && <div className="alert alert--error" role="alert">{error}</div>}
          <button className="btn" type="button" onClick={confirm} disabled={loading}>
            {loading ? 'Confirming…' : 'Confirm my email'}
          </button>
        </div>
      )}
    </section>
  );
}
