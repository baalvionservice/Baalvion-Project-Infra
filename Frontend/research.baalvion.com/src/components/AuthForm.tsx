'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { login, register, safeNext } from '@/lib/auth';
import { useAuth } from './Auth';
import { GoogleButton } from './GoogleButton';
import { useI18n } from './I18n';
import { rememberReferral } from './Growth';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const { reload } = useAuth();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const signup = mode === 'signup';
  // Google is the way in whenever it is set up. The email form shows only without it, or for an older email account signing in.
  const [google, setGoogle] = useState<boolean | null>(null);
  const [byEmail, setByEmail] = useState(false);
  const showEmail = google === false || byEmail;
  useEffect(() => { if (signup) rememberReferral(window.location.search); }, [signup]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    setError('');
    if (signup) {
      if (password.length < 12) return setError(t('auth.errPwShort'));
      if (password !== String(form.get('confirm') ?? '')) return setError(t('auth.errPwMismatch'));
      if (!form.get('terms')) return setError(t('auth.errTerms'));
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
      setError(err instanceof Error ? err.message : t('auth.errGeneric'));
      setBusy(false);
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit} noValidate>
      <h1 style={{ fontSize: 30 }}>{signup ? t('auth.signupTitle') : t('auth.loginTitle')}</h1>
      <p style={{ marginTop: 8 }}>{signup ? t('auth.signupLead') : t('auth.loginLead')}</p>
      <GoogleButton onAvailability={setGoogle} />
      {google === true && signup && <p className="note" style={{ marginTop: 16, textAlign: 'center' }}>{t('auth.agree')}<Link href="/terms">{t('auth.terms')}</Link>{t('auth.and')}<Link href="/privacy">{t('auth.privacy')}</Link>.</p>}
      {google === true && !byEmail && (signup
        ? <div style={{ marginTop: 12 }}><button type="button" className="btn btn-lg" style={{ width: '100%' }} onClick={() => setByEmail(true)}>Continue with Email</button></div>
        : <p style={{ marginTop: 16, textAlign: 'center' }}><button type="button" className="btn btn-quiet" onClick={() => setByEmail(true)}>I have an older email account</button></p>)}
      {google === null && <p className="note" style={{ marginTop: 22 }}>{t('common.wait')}</p>}
      {showEmail && <div className="form-grid">
        {signup && <label>{t('auth.name')}<input className="input" name="name" autoComplete="name" maxLength={120} /></label>}
        <label>{t('auth.email')}<input className="input" name="email" type="email" autoComplete="email" required /></label>
        <label>{t('auth.password')}<input className="input" name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} required /></label>
        {signup && <label>{t('auth.confirm')}<input className="input" name="confirm" type="password" autoComplete="new-password" required /></label>}
        {signup && (
          <label className="check">
            <input type="checkbox" name="terms" />
            <span>{t('auth.agree')}<Link href="/terms">{t('auth.terms')}</Link>{t('auth.and')}<Link href="/privacy">{t('auth.privacy')}</Link>.</span>
          </label>
        )}
      </div>}
      {error && <p role="alert" style={{ color: 'var(--bad)', marginTop: 14, fontSize: 15 }}>{error}</p>}
      {showEmail && <button className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: 20 }} disabled={busy}>{busy ? t('common.wait') : signup ? t('auth.create') : t('auth.login')}</button>}
      <p className="note" style={{ marginTop: 18, textAlign: 'center' }}>
        {signup ? <>{t('auth.haveAccount')}<Link href="/login">{t('auth.login')}</Link></> : <>{t('auth.new')}<Link href="/signup">{t('auth.createFree')}</Link></>}
      </p>
    </form>
  );
}
