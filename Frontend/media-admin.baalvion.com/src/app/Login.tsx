'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Geist } from 'next/font/google';
import { EnrolmentRequired, finishEnrolment, login, requestPasswordReset, resetPassword, startEnrolment, verifyCode, type Enrolment } from '@/lib/api';
import { AuthenticatorSetup } from './Security';
import AnimatedBackground from './login-experience/AnimatedBackground';
import BaalvionMark from './login-experience/BaalvionMark';
import MarketTicker from './login-experience/MarketTicker';
import './login-experience/login-experience.css';

// The same typeface as admin.baalvion.com's sign-in page.
const geist = Geist({ subsets: ['latin'], display: 'swap' });

const AREAS = ['Creators', 'Brands', 'Campaigns', 'Research', 'Payouts', 'Regions'];

type Step = 'password' | 'code' | 'enrol' | 'forgot' | 'forgot-sent' | 'reset' | 'reset-done';

/** Sign-in for Baalvion Media Network staff, in the admin.baalvion.com "terminal" design. */
export function Login({ onSignedIn, notice }: { onSignedIn: () => void; notice?: string }) {
  const [step, setStep] = useState<Step>('password');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [enrolment, setEnrolment] = useState<(Enrolment & { token: string }) | null>(null);
  const [email, setEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);

  // The reset email links here with ?reset_token=. Take it out of the address bar at once so it
  // does not linger in history or a shared screenshot.
  useEffect(() => {
    const url = new URL(window.location.href);
    const token = url.searchParams.get('reset_token');
    if (!token) return;
    setResetToken(token);
    setStep('reset');
    url.searchParams.delete('reset_token');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (step === 'reset' && resetToken) {
        const pw = String(data.get('newPassword'));
        if (pw.length < 8) throw new Error('Use at least 8 characters.');
        if (pw !== String(data.get('again'))) throw new Error('The two passwords are not the same.');
        await resetPassword(resetToken, pw);
        setResetToken(null);
        setStep('reset-done');
        return;
      }
      if (step === 'forgot') {
        await requestPasswordReset(String(data.get('email')));
        setStep('forgot-sent');
        return;
      }
      if (step === 'enrol' && enrolment) {
        await finishEnrolment(enrolment.token, String(data.get('code')));
      } else if (step === 'code' && challenge) {
        await verifyCode(challenge, String(data.get('code')));
      } else {
        const next = await login(String(data.get('email')), String(data.get('password')));
        if (next) {
          setChallenge(next);
          setStep('code');
          return;
        }
      }
      onSignedIn();
    } catch (err) {
      if (err instanceof EnrolmentRequired) {
        try {
          setEnrolment({ ...(await startEnrolment(err.challengeToken)), token: err.challengeToken });
          setStep('enrol');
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

  const backToSignIn = () => { setStep('password'); setError(''); };

  const heading: Record<Step, [string, string]> = {
    password: ['Sign in to Media Network', 'Access is limited to the screens and creators granted to your staff role.'],
    code: ['Enter your code', 'Open your authenticator app and type the six-digit code.'],
    enrol: ['Set up two-factor sign-in', 'Scan the code with an authenticator app, then type the six digits it shows.'],
    forgot: ['Reset your password', 'Enter your work email. If it has an account, we will email you a link to choose a new password.'],
    reset: ['Choose a new password', 'Pick something you do not use anywhere else. The link from your email works once.'],
    'reset-done': ['Password changed', 'Your password has been updated. Sign in with it to continue.'],
    'forgot-sent': ['Check your email', 'If that email has an account, a reset link is on its way. The link works once and expires soon.'],
  };
  const [title, sub] = heading[step];

  return (
    <div className={`bv-stage bv-stage--terminal ${geist.className}`}>
      <AnimatedBackground />

      <header className="bv-masthead">
        <div className="bv-masthead__brand">
          <BaalvionMark size={30} />
        </div>
        <span className="bv-masthead__rule" />
        <MarketTicker />
      </header>

      <div className="bv-terminal-shell">
        <aside className="bv-rail">
          <span className="bv-rail__eyebrow">
            <span className="bv-dot-live bv-dot-live--red" />
            Media Network console
          </span>
          <h2 className="bv-rail__title">
            The control room for <em>Baalvion Media Network</em>
          </h2>
          <span className="bv-rail__divider" />
          <p className="bv-rail__lede">
            One console for creators, brands and campaigns across every country, with regional teams,
            announcements and payouts behind a single identity and one permission model.
          </p>
          <div className="bv-domains">
            {AREAS.map((area) => <span key={area} className="bv-domain">{area}</span>)}
          </div>
        </aside>

        <main className="bv-terminal-main">
          <div className="bv-card">
            <div className="bv-stagger bv-stack">
              <div className="bv-stack bv-stack--tight">
                <div className="bv-eyebrow-row">
                  <span className="bv-eyebrow">
                    <span className="bv-dot-live bv-dot-live--red" />
                    Secure sign-in
                  </span>
                  <span className="bv-eyebrow bv-eyebrow--muted">
                    <Icon><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" /><path d="M9 12l2 2 4-4" /></Icon>
                    RS256
                  </span>
                </div>
                <h1 className="bv-title">{title}</h1>
                <p className="bv-sub">{sub}</p>
              </div>

              {notice && !error && step === 'password' && <p className="bv-notice" role="status">{notice}</p>}

              {step === 'forgot-sent' || step === 'reset-done' ? (
                <button type="button" className="bv-biobtn" onClick={backToSignIn}>
                  Back to sign in <Arrow />
                </button>
              ) : (
                /* method=post so a submit before hydration never puts the password in the address bar. */
                <form method="post" onSubmit={onSubmit} className="bv-form">
                  {step === 'enrol' && enrolment ? (
                    <div className="bv-enrol"><AuthenticatorSetup enrolment={enrolment} /></div>
                  ) : step === 'reset' ? (
                    <>
                      <Field id="newPassword" label="New password" icon={<Icon><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></Icon>}>
                        <input id="newPassword" name="newPassword" type="password" className="bv-input" required minLength={8} autoComplete="new-password" autoFocus />
                      </Field>
                      <Field id="again" label="Same password again" icon={<Icon><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></Icon>}>
                        <input id="again" name="again" type="password" className="bv-input" required minLength={8} autoComplete="new-password" />
                      </Field>
                    </>
                  ) : step === 'code' ? (
                    <Field id="code" label="Six-digit code" icon={<Icon><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></Icon>}>
                      <input id="code" name="code" className="bv-input" inputMode="numeric" pattern="\d{6}" maxLength={6} required autoComplete="one-time-code" autoFocus placeholder="000000" />
                    </Field>
                  ) : (
                    <Field id="email" label="Work email" icon={<Icon><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></Icon>}>
                      <input id="email" name="email" type="email" className="bv-input" required autoComplete="username" placeholder="you@baalvion.com" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={step === 'forgot'} />
                    </Field>
                  )}

                  {step === 'password' && (
                    <Field
                      id="password"
                      label="Password"
                      aside={<button type="button" className="bv-link bv-linkbtn" onClick={() => { setStep('forgot'); setError(''); }}>Forgot password?</button>}
                      icon={<Icon><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></Icon>}
                    >
                      <input id="password" name="password" type={showPassword ? 'text' : 'password'} className="bv-input" required autoComplete="current-password" placeholder="••••••••••••" />
                      <button type="button" className="bv-eye" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                        <Icon>{showPassword
                          ? <><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0112 6c5 0 9 4.5 10 6-.4.7-1.5 2.1-3 3.4M6.6 6.6C4.4 8 2.8 10.1 2 12c1 1.5 5 6 10 6 1.6 0 3-.4 4.3-1" /></>
                          : <><path d="M2 12c1-1.5 5-6 10-6s9 4.5 10 6c-1 1.5-5 6-10 6S3 13.5 2 12z" /><circle cx="12" cy="12" r="3" /></>}
                        </Icon>
                      </button>
                    </Field>
                  )}

                  {error && <p className="bv-err" role="alert">{error}</p>}

                  <button type="submit" disabled={busy} className={`bv-biobtn ${busy ? 'bv-biobtn--scan' : ''}`}>
                    {busy && <span className="bv-scanline" />}
                    {busy ? 'Please wait' : step === 'reset' ? 'Change password' : step === 'forgot' ? 'Email me a reset link' : step === 'password' ? 'Sign in' : 'Verify'}
                    {!busy && <Arrow />}
                  </button>

                  {step !== 'password' && (
                    <button type="button" className="bv-link bv-linkbtn bv-back" onClick={backToSignIn}>Back to sign in</button>
                  )}
                </form>
              )}

              <div className="bv-trust">
                <span>Encrypted session</span>
                <span>One identity, every console</span>
              </div>
            </div>
          </div>
        </main>
      </div>

      <footer className="bv-footer">
        Baalvion Media Network · Baalvion Industries Private Limited · © 2026
      </footer>
    </div>
  );
}

function Field({ id, label, icon, aside, children }: { id: string; label: string; icon: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="bv-field">
      <div className="bv-row-between">
        <label htmlFor={id} className="bv-label">{label}</label>
        {aside}
      </div>
      <div className="bv-input-wrap">
        <span className="bv-input-icon">{icon}</span>
        {children}
      </div>
    </div>
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const Arrow = () => <Icon><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></Icon>;
