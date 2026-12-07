'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AuthShell, MailIcon, ShieldIcon } from '@/components/auth/authShell';
import { authPost } from '@/lib/authApi';
import { useAction } from '@/lib/useLoad';

export default function ForgotPasswordPage() {
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim();
    void run(async () => {
      await authPost('forgot-password', { email });
      setSent(true);
    });
  }

  return (
    <AuthShell>
      <div className="rk-card">
        <div className="rk-row"><span className="rk-eyebrow"><span className="rk-live" />Reset password</span><span className="rk-eyebrow rk-muted"><ShieldIcon />Email link</span></div>
        <h1 className="rk-h1">Choose a new password</h1>
        <p className="rk-sub">Enter your work email. If it belongs to an account, we send a link where you set your own password.</p>
        {sent ? (
          <p role="status" className="rk-note" style={{ marginTop: 22 }}>If that email belongs to an account, a reset link is on its way. It can take a few minutes, and may land in spam.</p>
        ) : (
          <form method="post" onSubmit={submit} className="rk-form">
            <div>
              <label htmlFor="email" className="rk-label">Work email</label>
              <div className="rk-wrap"><MailIcon /><input id="email" name="email" type="email" className="rk-input" autoComplete="email" required placeholder="you@baalvion.com" /></div>
            </div>
            {error && <p role="alert" className="rk-alert">{error}</p>}
            <button type="submit" disabled={busy} aria-busy={busy || undefined} className={`rk-btn ${busy ? 'rk-scan' : ''}`}>{busy ? 'Sending' : 'Send reset link'}</button>
          </form>
        )}
        <p className="rk-aside-note"><Link href="/login" className="rk-link">Back to sign in</Link></p>
      </div>
    </AuthShell>
  );
}
