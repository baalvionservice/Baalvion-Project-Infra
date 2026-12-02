'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { currentUser, logout, onAuthChange, restoreSession } from '@/lib/auth';

type State = { status: 'loading' | 'out' | 'in'; email: string | null; verified: boolean; signOut: () => Promise<void>; reload: () => Promise<void> };
const Ctx = createContext<State>({ status: 'loading', email: null, verified: false, signOut: async () => {}, reload: async () => {} });
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<State['status']>('loading');
  const [email, setEmail] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  const sync = useCallback(async () => {
    if (await restoreSession()) { const me = await currentUser(); setEmail(me.email); setVerified(me.verified); setStatus('in'); } else { setEmail(null); setVerified(false); setStatus('out'); }
  }, []);

  useEffect(() => {
    // Coming back from Google sign-in leaves a marker in the address; it is not needed once the session is restored.
    const url = new URL(window.location.href);
    if (url.searchParams.get('oauth') === 'ok') { url.searchParams.delete('oauth'); window.history.replaceState(null, '', url.pathname + url.search); }
    sync();
    // Sign-in or sign-out elsewhere on the page updates the header at once.
    return onAuthChange(() => { sync(); });
  }, [sync]);

  const signOut = useCallback(async () => { await logout(); setStatus('out'); setEmail(null); setVerified(false); }, []);
  const value = useMemo(() => ({ status, email, verified, signOut, reload: sync }), [status, email, verified, signOut, sync]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function HeaderAuth() {
  const { status, signOut } = useAuth();
  if (status === 'loading') return <span style={{ width: 150 }} aria-hidden="true" />;
  if (status === 'in') {
    return (
      <span style={{ display: 'inline-flex', gap: 8 }}>
        <Link href="/account" className="btn btn-quiet">My keywords</Link>
        <Link href="/channels" className="btn btn-quiet">My channels</Link>
        <Link href="/ai" className="btn btn-quiet">AI help</Link>
        <Link href="/plan" className="btn btn-quiet">My plan</Link>
        <button className="btn" onClick={signOut}>Log out</button>
      </span>
    );
  }
  return (
    <span style={{ display: 'inline-flex', gap: 8 }}>
      <Link href="/login" className="btn btn-quiet">Log in</Link>
      <Link href="/signup" className="btn btn-primary">Sign up free</Link>
    </span>
  );
}
