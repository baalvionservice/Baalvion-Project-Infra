'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api/client';
import type { Me } from '@/lib/types';
import { session } from './session';

interface IdentityState {
  status: 'loading' | 'signed-out' | 'signed-in';
  email: string | null;
  me: Me | null;
  /** Set when signed in but the account details could not be read. */
  accountError: string | null;
  refresh: (probe?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<IdentityState | null>(null);

// The gateway's cookies are HttpOnly, so the page cannot tell a visitor from a returning member
// without asking, and asking costs a visitor two 401s. This marker carries no credential; it only
// records that a session existed in this browser, so visitors are never probed.
const MARKER = 'bv_ai_seen';
const hasMarker = () => typeof document !== 'undefined' && document.cookie.split('; ').some((c) => c.startsWith(`${MARKER}=`));
const setMarker = (on: boolean) => {
  document.cookie = on ? `${MARKER}=1; Path=/; Max-Age=${60 * 60 * 24 * 30}; SameSite=Lax` : `${MARKER}=; Path=/; Max-Age=0; SameSite=Lax`;
};

export function IdentityProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<IdentityState['status']>('loading');
  const [email, setEmail] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);

  const refresh = useCallback(async (probe = false) => {
    if (!probe && !hasMarker()) {
      setStatus('signed-out');
      return;
    }
    const s = await session.getSession(true);
    setMarker(s.authenticated);
    if (!s.authenticated) {
      setStatus('signed-out');
      setMe(null);
      setEmail(null);
      return;
    }
    setEmail(s.email ?? null);
    const r = await api.get<Me>('/me');
    if (r.ok) setMe(r.data);
    setAccountError(r.ok ? null : r.error.message);
    setStatus('signed-in');
  }, []);

  const signOut = useCallback(async () => {
    await session.logout();
    setMarker(false);
    setStatus('signed-out');
    setMe(null);
    setEmail(null);
  }, []);

  useEffect(() => {
    // Coming back from Google: the session cookie is new and the marker is not there yet.
    const url = new URL(window.location.href);
    const returned = url.searchParams.get('oauth') === 'ok';
    if (returned) {
      url.searchParams.delete('oauth');
      window.history.replaceState(null, '', url);
    }
    void refresh(returned);
  }, [refresh]);

  const value = useMemo(() => ({ status, email, me, accountError, refresh, signOut }), [status, email, me, accountError, refresh, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useIdentity() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useIdentity outside IdentityProvider');
  return v;
}
