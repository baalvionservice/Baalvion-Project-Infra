'use client';

import { useEffect, useState } from 'react';
import { baalvion } from '@/lib/baalvion';

/** Asks a signed-in person to accept the current terms. Does nothing once accepted. */
export function TermsBanner() {
  const [version, setVersion] = useState('');

  useEffect(() => {
    baalvion.get('/media/account/consent').then(
      (res) => !res.data.data.accepted && setVersion(res.data.data.version),
      () => undefined,
    );
  }, []);

  if (!version) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-100 px-4 py-3 text-sm text-slate-900">
      <p className="flex-1">
        Please read and accept the current <a href="/legal/terms" className="underline">terms</a> and{' '}
        <a href="/legal/privacy" className="underline">privacy policy</a>.
      </p>
      <button type="button" className="rounded-lg bg-slate-950 px-4 py-2 font-bold text-white" onClick={() => baalvion.post('/media/account/consent', { version }).then(() => setVersion(''), () => undefined)}>
        I accept
      </button>
    </div>
  );
}
