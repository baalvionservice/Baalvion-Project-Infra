'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { login, register, safeNext } from '@/lib/auth';
import { useAuth } from './Auth';
import { GoogleButton } from './GoogleButton';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const { reload } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const signup = mode === 'signup';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    setError('');
    if (signup) {
      if (password.length < 12) return setError('Use at least 12 characters for your password.');
      if (password !== String(form.get('confirm') ?? '')) return setError('Those passwords do not match.');
      if (!form.get('terms')) return setError('Please confirm you are 18 or older and accept the terms and privacy policy.');
    }
    setBusy(true);
    try {
      if (signup) await register(email, password, String(form.get('name') ?? '').trim() || undefined);
      else await login(email, password);
      // The page we go to may need the session at once, so wait until the header and pages know about it.
      await reload();
      // A new account goes to its own page first, where the "check your email" notice is, then on to where they were going.
      const next = safeNext(new URLSearchParams(window.location.search).get('next'));
      router.push(signup ? `/account?${new URLSearchParams({ welcome: '1', next })}` : next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again.');
      setBusy(false);
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit} noValidate>
      <h1 style={{ fontSize: 30 }}>{signup ? 'Create your free account' : 'Welcome back'}</h1>
      <p style={{ marginTop: 8 }}>{signup ? 'Save keywords, see how they change, and pick up where you left off.' : 'Log in to see your saved keywords.'}</p>
      <GoogleButton />
      <div className="form-grid">
        {signup && <label>Name (optional)<input className="input" name="name" autoComplete="name" maxLength={120} /></label>}
        <label>Email<input className="input" name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input className="input" name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} required /></label>
        {signup && <label>Confirm password<input className="input" name="confirm" type="password" autoComplete="new-password" required /></label>}
        {signup && (
          <label className="check">
            <input type="checkbox" name="terms" />
            <span>I am 18 or older and agree to the <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.</span>
          </label>
        )}
      </div>
      {error && <p role="alert" style={{ color: 'var(--bad)', marginTop: 14, fontSize: 15 }}>{error}</p>}
      <button className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: 20 }} disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}</button>
      <p className="note" style={{ marginTop: 18, textAlign: 'center' }}>
        {signup ? <>Already have an account? <Link href="/login">Log in</Link></> : <>New here? <Link href="/signup">Create a free account</Link></>}
      </p>
    </form>
  );
}
