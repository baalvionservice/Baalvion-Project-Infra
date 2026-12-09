'use client';

import { useState, type FormEvent } from 'react';
import { resetPassword, type ApiError } from '@/lib/api';

/** Choose-a-new-password screen opened from the reset email. The token comes from the link. */
export function ResetPassword({ brandName, tagline, token, next }: { brandName: string; tagline: string; token: string | null; next: { href: string; label: string } }) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== again) return setError('The two passwords are not the same.');
    setLoading(true);
    setError('');
    try {
      await resetPassword({ token, newPassword: password });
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
          <h1 className="h1">Password changed</h1>
          <p className="sub">Your password has been updated. You can now sign in with it on any Baalvion site.</p>
          <a className="btn" href={next.href}>{next.label}</a>
        </div>
      ) : !token ? (
        <div className="step">
          <h1 className="h1">This link is incomplete</h1>
          <p className="sub">Open the link from your email again, or request a new reset email from the site you sign in to.</p>
        </div>
      ) : (
        <div className="step">
          <h1 className="h1">Choose a new password</h1>
          <p className="sub">Pick something you do not use anywhere else. This link works once.</p>
          <form onSubmit={onSubmit} noValidate>
            <div className="field">
              <label className="label" htmlFor="password">New password</label>
              <input id="password" className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="again">Same password again</label>
              <input id="again" className="input" type="password" autoComplete="new-password" minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} />
            </div>
            {error && <div className="alert alert--error" role="alert">{error}</div>}
            <button className="btn" type="submit" disabled={loading || !password || !again}>
              {loading ? 'Saving…' : 'Change password'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
