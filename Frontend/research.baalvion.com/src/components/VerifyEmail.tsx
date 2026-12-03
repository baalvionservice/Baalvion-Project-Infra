'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { verifyEmail } from '@/lib/auth';
import { useAuth } from './Auth';
import { Icon } from './Icon';

export function VerifyEmail() {
  const { reload } = useAuth();
  const [state, setState] = useState<'working' | 'done' | 'failed'>('working');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) { setState('failed'); setMessage('This link is incomplete. Open the link from the email again.'); return; }
    verifyEmail(token).then(
      () => { setState('done'); reload(); },
      (err: Error) => { setState('failed'); setMessage(err.message || 'This link is not valid, or it has expired.'); },
    );
  }, [reload]);

  return (
    <div className="wrap section" style={{ display: 'grid', placeItems: 'start center', minHeight: '55vh' }}>
      <div className="card auth-card" style={{ textAlign: 'center' }}>
        {state === 'working' && <><h1 style={{ fontSize: 28 }}>Verifying your email…</h1><div className="skeleton" style={{ height: 40, marginTop: 24 }} /></>}
        {state === 'done' && (
          <>
            <p className="ok" style={{ justifyContent: 'center' }}><Icon name="check" />Email verified</p>
            <h1 style={{ fontSize: 28, marginTop: 10 }}>You’re all set</h1>
            <p style={{ marginTop: 10 }}>You can now save and check keywords.</p>
            <p style={{ marginTop: 22 }}><Link href="/account" className="btn btn-primary btn-lg">Go to my keywords</Link></p>
          </>
        )}
        {state === 'failed' && (
          <>
            <h1 style={{ fontSize: 28 }}>We could not verify that link</h1>
            <p style={{ marginTop: 10 }}>{message}</p>
            <p style={{ marginTop: 22 }}><Link href="/account" className="btn btn-primary">Log in to get a new link</Link></p>
          </>
        )}
      </div>
    </div>
  );
}
