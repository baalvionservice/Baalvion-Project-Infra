'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { currentEmail, logout, onAuthChange, restoreSession } from '@/lib/auth';

type State = { status: 'loading' | 'out' | 'in'; email: string | null; signOut: () => Promise<void> };
const Ctx = createContext<State>({ status: 'loading', email: null, signOut: async () => {} });
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<State['status']>('loading');
  const [email, setEmail] = useState<string | null>(null);

  const sync = useCallback(async () => {
    if (await restoreSession()) { setEmail(await currentEmail()); setStatus('in'); } else { setEmail(null); setStatus('out'); }
  }, []);

  useEffect(() => {
    sync();
    // Sign-in or sign-out elsewhere on the page updates the header at once.
    return onAuthChange(() => { sync(); });
  }, [sync]);

  const signOut = useCallback(async () => { await logout(); setStatus('out'); setEmail(null); }, []);
  const value = useMemo(() => ({ status, email, signOut }), [status, email, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function HeaderAuth() {
  const { status, signOut } = useAuth();
  if (status === 'loading') return <span style={{ width: 150 }} aria-hidden="true" />;
  if (status === 'in') {
    return (
      <span style={{ display: 'inline-flex', gap: 8 }}>
        <Link href="/account" className="btn btn-quiet">My keywords</Link>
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
