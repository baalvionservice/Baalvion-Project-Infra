'use client';

import { useState, type FormEvent } from 'react';
import { ApiProblem, joinWaitlist } from '@/lib/api';
import { Icon } from './Icon';

export function Waitlist({ plan, label }: { plan: 'creator' | 'premium' | 'agency' | 'api'; label: string }) {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState('busy');
    setError('');
    try {
      await joinWaitlist(email, plan);
      setState('done');
    } catch (err) {
      setError(err instanceof ApiProblem && err.status === 400 ? 'Please check the email address.' : err instanceof Error ? err.message : 'Please try again.');
      setState('idle');
    }
  }

  if (state === 'done') return <p className="ok" role="status"><Icon name="check" /> You’re on the list. We’ll email you once.</p>;
  return (
    <form className="waitlist" onSubmit={submit}>
      <label className="sr-only" htmlFor={`wl-${plan}`}>Email address</label>
      <input id={`wl-${plan}`} className="input" type="email" required placeholder="you@example.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
      <label>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required style={{ marginTop: 4 }} />
        <span>I agree to be emailed once when this plan opens. See the <a href="/privacy">privacy policy</a>.</span>
      </label>
      <button className="btn btn-primary" disabled={state === 'busy' || !consent}>{state === 'busy' ? 'Joining…' : label}</button>
      {error && <p role="alert" style={{ color: 'var(--bad)', fontSize: 14 }}>{error}</p>}
    </form>
  );
}
