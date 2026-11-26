'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AuthCard, authPost } from '@/components/media/AuthCard';

export default function VerifyEmailPage() {
  const [state, setState] = useState<'checking' | 'done' | 'failed' | 'waiting'>('checking');
  const [error, setError] = useState('');
  const sent = useRef(false);

  // The link works once, so it must be sent once.
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) return setState('waiting');
    authPost('verify-email', { token }).then(
      () => setState('done'),
      (err) => {
        setError(err.message);
        setState('failed');
      },
    );
  }, []);

  return (
    <AuthCard title="Verify your email">
      {state === 'checking' && <p role="status">Checking your link…</p>}
      {state === 'waiting' && <p>Open the link in the email we sent you. Check your spam folder too.</p>}
      {state === 'done' && (
        <p role="status">
          Your email is verified. <Link href="/account" className="font-semibold underline">Continue</Link>
        </p>
      )}
      {state === 'failed' && (
        <p role="alert" className="text-red-700">
          {error} The link may have expired or been used already. <Link href="/help-desk" className="underline">Ask for help</Link>.
        </p>
      )}
    </AuthCard>
  );
}
