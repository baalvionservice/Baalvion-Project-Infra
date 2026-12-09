'use client';

import { useState } from 'react';
import { resendVerification } from '@/lib/auth';
import { useAuth } from './Auth';
import { Icon } from './Icon';

/** Shown to a signed-in person whose email is not verified yet. Saving and checking need a verified email. */
export function VerifyNotice() {
  const { status, verified, email, reload } = useAuth();
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState('');
  if (status !== 'in' || verified || !email) return null;

  async function resend() {
    setState('busy'); setError('');
    try { await resendVerification(email as string); setState('sent'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not send the email. Try again later.'); setState('idle'); }
  }

  return (
    <div className="alert warn" role="status" style={{ marginTop: 22 }}>
      <Icon name="alert" />
      <div>
        <b>Please verify your email address</b>
        <p>We sent a link to {email}. Until you open it you can look around, but you cannot save or check keywords. It can take a few minutes, and may land in spam.</p>
        <p style={{ marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" style={{ color: 'var(--ink)' }} onClick={resend} disabled={state === 'busy' || state === 'sent'}>{state === 'sent' ? 'Sent, check your inbox' : state === 'busy' ? 'Sending…' : 'Send the link again'}</button>
          <button className="btn btn-quiet" style={{ color: 'var(--ink)' }} onClick={() => reload()}>I have verified</button>
        </p>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
