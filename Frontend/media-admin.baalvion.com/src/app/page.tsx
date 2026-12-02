'use client';

import { useCallback, useEffect, useState } from 'react';
import { logout, restoreSession } from '@/lib/api';
import { IDLE_MS, idleFor, markActive } from '@/lib/idle';
import { Console } from './Console';
import { IdleGuard } from './IdleGuard';
import { Login } from './Login';

export default function AdminPage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  const [timedOut, setTimedOut] = useState(false);

  const signOut = useCallback((idle: boolean) => {
    setTimedOut(idle);
    logout().catch(() => undefined).finally(() => setSignedIn(false));
  }, []);
  const onIdle = useCallback(() => signOut(true), [signOut]);

  useEffect(() => {
    restoreSession().then((restored) => {
      // A browser reopened after the limit must not pick up where it left off.
      if (restored && idleFor() >= IDLE_MS) return signOut(true);
      if (restored) markActive();
      setSignedIn(restored);
    });
  }, [signOut]);

  if (signedIn === null) return <p className="login" role="status">Loading…</p>;
  if (!signedIn) {
    return (
      <Login
        notice={timedOut ? `You were signed out after ${IDLE_MS / 60_000} minutes without activity.` : undefined}
        onSignedIn={() => { markActive(); setTimedOut(false); setSignedIn(true); }}
      />
    );
  }
  return (
    <>
      <Console onSignOut={() => signOut(false)} />
      <IdleGuard onIdle={onIdle} />
    </>
  );
}
