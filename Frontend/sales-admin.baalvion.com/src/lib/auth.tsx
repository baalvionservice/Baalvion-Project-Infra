'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SIGNED_OUT } from './api';
import { BASE_PATH, session } from './session';

interface Auth {
  status: 'loading' | 'signed-out' | 'signed-in';
  userId: string;
  email: string;
  isOperator: boolean;
  refresh: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const Context = createContext<Auth | null>(null);

// The gateway cookies are HttpOnly, so asking is the only way to know about a session, and
// asking as a visitor logs 401s. This marker holds no credential: it only says one existed.
const MARKER = 'bv_sales_admin_seen';
const seen = () => document.cookie.split('; ').some((c) => c.startsWith(`${MARKER}=`));
const remember = (on: boolean) => {
  document.cookie = `${MARKER}=${on ? 1 : ''}; Path=/; SameSite=Lax; Max-Age=${on ? 60 * 60 * 24 * 7 : 0}`;
};

const SIGNED_OUT_STATE = { status: 'signed-out' as const, userId: '', email: '', roles: [] as string[] };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ status: Auth['status']; userId: string; email: string; roles: string[] }>({
    ...SIGNED_OUT_STATE,
    status: 'loading',
  });

  const refresh = useCallback(async () => {
    const current = await session.getSession(true);
    remember(current.authenticated);
    setState(
      current.authenticated
        ? { status: 'signed-in', userId: String(current.userId ?? ''), email: current.email ?? '', roles: current.roles ?? [] }
        : SIGNED_OUT_STATE,
    );
    return current.authenticated;
  }, []);

  const signOut = useCallback(async () => {
    await session.logout();
    remember(false);
    // A full load drops everything held in memory, and the next person starts at the front.
    window.location.assign(`${BASE_PATH}/login`);
  }, []);

  useEffect(() => {
    if (seen()) void refresh();
    else setState(SIGNED_OUT_STATE);
    const expired = () => {
      remember(false);
      setState(SIGNED_OUT_STATE);
    };
    window.addEventListener(SIGNED_OUT, expired);
    return () => window.removeEventListener(SIGNED_OUT, expired);
  }, [refresh]);

  const value = useMemo<Auth>(
    () => ({
      status: state.status,
      userId: state.userId,
      email: state.email,
      isOperator: state.roles.some((r) => r === 'super_admin' || r === 'platform_admin'),
      refresh,
      signOut,
    }),
    [state, refresh, signOut],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAuth(): Auth {
  const value = useContext(Context);
  if (!value) throw new Error('useAuth needs AuthProvider');
  return value;
}
