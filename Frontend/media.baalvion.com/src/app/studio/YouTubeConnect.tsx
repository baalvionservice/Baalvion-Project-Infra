'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { action, apiMessage, card } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

export function YouTubeConnect() {
  const [message, setMessage] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const finished = useRef(false);

  // Google sends the creator back here with ?code=…&state=…
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    if (!code || !state || finished.current) return;
    finished.current = true;
    window.history.replaceState(null, '', window.location.pathname);
    setMessage('Checking your channel…');
    baalvion.post('/media/creator/youtube/finish', { code, state }).then(
      (res) => setMessage(`Verified: ${res.data.data.verified.join(', ')}. Reload to see it below.`),
      (err) => setMessage(apiMessage(err)),
    );
  }, []);

  // Google sign-in is offered only once the server has been set up for it.
  useEffect(() => {
    baalvion.get('/media/creator/youtube').then((res) => setEnabled(res.data.data.enabled), () => undefined);
  }, []);

  async function connect() {
    try {
      const res = await baalvion.post('/media/creator/youtube/start', { consent: true });
      window.location.assign(res.data.data.url);
    } catch (err) {
      setMessage(apiMessage(err));
    }
  }

  if (!enabled) return null;

  return (
    <section className={card}>
      <h2 className="text-2xl">Prove your YouTube channel</h2>
      <p className="mt-1 text-sm text-slate-600">
        First add your channel ID below. Then sign in with Google so we can confirm it is yours. We check once, give the access back, and store nothing new from your Google account.
      </p>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1" />
        <span>
          I accept the <Link href="/legal/privacy" className="underline">privacy policy</Link>, the <Link href="/legal/terms" className="underline">terms</Link> and the{' '}
          <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="underline">YouTube Terms of Service</a>.
        </span>
      </label>
      <button type="button" disabled={!agreed} onClick={connect} className={`${action} mt-3 disabled:opacity-50`}>Verify with Google</button>
      <p role="status" className="mt-2 text-sm">{message}</p>
    </section>
  );
}
