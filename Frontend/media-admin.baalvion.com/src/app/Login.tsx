'use client';

import { useState, type FormEvent } from 'react';
import { login, verifyCode } from '@/lib/api';

export function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [challenge, setChallenge] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (challenge) {
        await verifyCode(challenge, String(data.get('code')));
      } else {
        const next = await login(String(data.get('email')), String(data.get('password')));
        if (next) {
          setChallenge(next);
          return;
        }
      }
      onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form onSubmit={onSubmit} className="card">
        <h1>Baalvion Media Admin</h1>
        {challenge ? (
          <label key="code">
            Six-digit code
            <input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} required autoComplete="one-time-code" autoFocus />
          </label>
        ) : (
          <>
            <label>
              Email
              <input name="email" type="email" required autoComplete="username" />
            </label>
            <label>
              Password
              <input name="password" type="password" required autoComplete="current-password" />
            </label>
          </>
        )}
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : challenge ? 'Verify' : 'Sign in'}</button>
      </form>
    </main>
  );
}
