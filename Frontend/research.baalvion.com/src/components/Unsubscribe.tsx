'use client';

import { useState } from 'react';

export function Unsubscribe({ token }: { token: string }) {
  const [state, setState] = useState<'ask' | 'busy' | 'done' | 'bad'>('ask');
  const go = async () => {
    setState('busy');
    const res = await fetch('/api/research/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }).catch(() => null);
    setState(res?.ok ? 'done' : 'bad');
  };
  return (
    <main className="container" style={{ maxWidth: 560, margin: '64px auto' }}>
      <h1>Weekly summary</h1>
      {state === 'done' ? <p role="status">Done. You will not get the weekly summary any more. You can turn it back on from your channel page.</p>
        : state === 'bad' ? <p role="alert">This link is not valid, or the summary is already off.</p>
        : <>
          <p>Stop the weekly summary email from Baalvion Research?</p>
          <button type="button" className="btn" disabled={state === 'busy' || !token} onClick={go}>{state === 'busy' ? 'Stopping…' : 'Stop the weekly email'}</button>
        </>}
    </main>
  );
}
