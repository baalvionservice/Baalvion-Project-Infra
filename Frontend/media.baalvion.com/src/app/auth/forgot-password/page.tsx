'use client';

import { useReady } from '@/hooks/use-ready';
import { useState, type FormEvent } from 'react';
import { AuthCard, authPost } from '@/components/media/AuthCard';
import { action, field } from '@/components/media/dashboard';

export default function ForgotPasswordPage() {
  const ready = useReady();
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState('sending');
    setError('');
    try {
      await authPost('forgot-password', { email: new FormData(event.currentTarget).get('email') });
      setState('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setState('idle');
    }
  }

  return (
    <AuthCard title="Reset your password">
      {state === 'sent' ? (
        // The same answer whether or not the address has an account.
        <p role="status">If that email has an account, we have sent it a link. Check your spam folder too.</p>
      ) : (
        <form method="post" onSubmit={onSubmit} className="space-y-4 font-medium">
          <label className="block">Email<input name="email" type="email" required autoComplete="email" className={field} /></label>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <button disabled={!ready || state === 'sending'} className={`${action} w-full disabled:opacity-60`}>Send the link</button>
        </form>
      )}
    </AuthCard>
  );
}
