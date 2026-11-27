'use client';

import { useState, type FormEvent } from 'react';
import { EnrolmentRequired, finishEnrolment, login, startEnrolment, verifyCode, type Enrolment } from '@/lib/api';
import { AuthenticatorSetup } from './Security';
import { Alert } from './ui/kit';

export function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [challenge, setChallenge] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [enrolment, setEnrolment] = useState<(Enrolment & { token: string }) | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (enrolment) {
        await finishEnrolment(enrolment.token, String(data.get('code')));
      } else if (challenge) {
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
      if (err instanceof EnrolmentRequired) {
        try {
          setEnrolment({ ...(await startEnrolment(err.challengeToken)), token: err.challengeToken });
        } catch {
          setError('Could not start two-factor setup. Sign in again.');
        }
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not sign in');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form onSubmit={onSubmit} className="card">
        <div className="brand">
          <span className="mark" aria-hidden="true">B</span>
          <div>
            <b>Baalvion Media</b>
            <small>Admin</small>
          </div>
        </div>
        <h1 style={{ marginBottom: '1.25rem' }}>{enrolment ? 'Set up two-factor sign-in' : challenge ? 'Enter your code' : 'Sign in'}</h1>
        {enrolment ? (
          <AuthenticatorSetup enrolment={enrolment} />
        ) : challenge ? (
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
        {error && <Alert>{error}</Alert>}
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : challenge || enrolment ? 'Verify' : 'Sign in'}</button>
      </form>
    </main>
  );
}
