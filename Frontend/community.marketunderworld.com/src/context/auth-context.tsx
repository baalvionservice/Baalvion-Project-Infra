"use client"

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { gatewayAuth, GatewayIdentity, LoginOutcome, MfaSetup } from '@/lib/auth/gateway-session';
import { getMyMember } from '@/lib/api/members';

interface AuthContextType {
  user: GatewayIdentity | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<LoginOutcome>;
  completeMfa: (challengeToken: string, code: string) => Promise<GatewayIdentity | null>;
  mfaEnrollStart: (challengeToken: string) => Promise<MfaSetup>;
  mfaEnroll: (challengeToken: string, code: string) => Promise<GatewayIdentity | null>;
  register: (email: string, password: string, fullName?: string) => Promise<GatewayIdentity | null>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<GatewayIdentity | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    const current = await gatewayAuth.getCurrentUser();
    setUser(current);
  }, []);

  useEffect(() => {
    (async () => {
      setIsLoading(true);
      await refresh();
      setIsLoading(false);
    })();
  }, [refresh]);

  // Everyone who signs in gets their permanent member number the first time we see them. The call
  // creates it on demand; once per browser session is enough.
  useEffect(() => {
    if (!user) return;
    try {
      if (sessionStorage.getItem('mu_member_ensured') === user.id) return;
      sessionStorage.setItem('mu_member_ensured', user.id);
    } catch { /* storage blocked: just call it */ }
    getMyMember().catch(() => { /* not critical here; the dashboard retries */ });
  }, [user]);

  const login = useCallback(async (email: string, password: string) => {
    const outcome = await gatewayAuth.login(email, password);
    if (outcome.kind === 'signedIn') setUser(outcome.identity);
    return outcome;
  }, []);

  const completeMfa = useCallback(async (challengeToken: string, code: string) => {
    const identity = await gatewayAuth.completeMfa(challengeToken, code);
    setUser(identity);
    return identity;
  }, []);

  const mfaEnrollStart = useCallback((challengeToken: string) => gatewayAuth.mfaEnrollStart(challengeToken), []);

  const mfaEnroll = useCallback(async (challengeToken: string, code: string) => {
    const identity = await gatewayAuth.mfaEnroll(challengeToken, code);
    setUser(identity);
    return identity;
  }, []);

  const register = useCallback(async (email: string, password: string, fullName?: string) => {
    const identity = await gatewayAuth.register(email, password, fullName);
    setUser(identity);
    return identity;
  }, []);

  const logout = useCallback(async () => {
    await gatewayAuth.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, isAuthenticated: !!user, login, completeMfa, mfaEnrollStart, mfaEnroll, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
