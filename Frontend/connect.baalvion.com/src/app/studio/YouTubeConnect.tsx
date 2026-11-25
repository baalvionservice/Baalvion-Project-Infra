'use client';

import { useEffect, useRef, useState } from 'react';
import { action, apiMessage, card } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

export function YouTubeConnect() {
  const [message, setMessage] = useState('');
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
      (res) => setMessage(`Verified: ${res.data.data.verified.map((c: { title: string }) => c.title).join(', ')}. Reload to see it below.`),
      (err) => setMessage(apiMessage(err)),
    );
  }, []);

  async function connect() {
    try {
      const res = await baalvion.post('/media/creator/youtube/start');
      window.location.assign(res.data.data.url);
    } catch (err) {
      setMessage(apiMessage(err));
    }
  }

  return (
    <section className={card}>
      <h2 className="text-2xl">Prove your YouTube channel</h2>
      <p className="mt-1 text-sm text-slate-600">
        Sign in with Google so we can see which channel is yours. We read the channel name and ID once, and keep no access to your account.
      </p>
      <button type="button" onClick={connect} className={`${action} mt-3`}>Verify with Google</button>
      <p role="status" className="mt-2 text-sm">{message}</p>
    </section>
  );
}
