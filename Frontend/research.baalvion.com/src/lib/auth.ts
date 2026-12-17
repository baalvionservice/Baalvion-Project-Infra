'use client';

// Sign-in for the research site uses the shared Baalvion identity service, through this site's own address (/auth-bff/…).
// The access token lives in memory only; a refresh cookie that scripts cannot read restores it after a reload.
export class AuthError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

let accessToken: string | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());
export const onAuthChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

async function raw(path: string, init: RequestInit = {}) {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new AuthError(body?.error?.message || body?.message || 'Something went wrong. Please try again.', res.status, body?.error?.code);
  return body?.data ?? body;
}

// Several parts of a page may ask at once; they must share one refresh, because the service rotates the refresh token.
let restoring: Promise<boolean> | null = null;
export function restoreSession(): Promise<boolean> {
  restoring ??= raw('/auth-bff/refresh', { method: 'POST' })
    .then((data) => { accessToken = data.accessToken ?? null; })
    .catch(() => { accessToken = null; })
    .then(() => accessToken !== null)
    .finally(() => { restoring = null; });
  return restoring;
}

export const isSignedIn = () => accessToken !== null;

export async function login(email: string, password: string) {
  const data = await raw('/auth-bff/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (data.mfa_required || data.mfa_enrollment_required) {
    throw new AuthError('This account uses two-step sign-in, which this site does not support yet. Use an account without it.', 400);
  }
  accessToken = data.accessToken;
  notify();
}

export async function register(email: string, password: string, fullName?: string) {
  await raw('/auth-bff/register', { method: 'POST', body: JSON.stringify({ email, password, ...(fullName ? { fullName } : {}) }) });
  await login(email, password);
}

export async function logout() {
  try { await authed('/auth-bff/logout', { method: 'POST' }); } catch { /* the cookie may already be gone */ }
  accessToken = null;
  notify();
}

/** A call that needs the signed-in user. A rejected token is refreshed once and retried. */
export async function authed<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  // A page often asks before the session is back after a reload; wait for it once instead of sending a call that is bound to be refused.
  if (accessToken === null) await restoreSession();
  try {
    return await raw(path, init);
  } catch (err) {
    if (err instanceof AuthError && err.status === 401 && (await restoreSession())) return raw(path, init);
    throw err;
  }
}

export interface Me { email: string | null; verified: boolean }

export async function currentUser(): Promise<Me> {
  try {
    const me = await authed<{ email?: string; emailVerified?: boolean; user?: { email?: string; emailVerified?: boolean } }>('/auth-bff/me');
    const u = me.user ?? me;
    return { email: u.email ?? null, verified: u.emailVerified === true };
  } catch {
    return { email: null, verified: false };
  }
}

/** Confirms the link from the verification email. */
export const verifyEmail = (token: string) => raw('/auth-bff/verify-email', { method: 'POST', body: JSON.stringify({ token }) });

/** Asks for a new verification link. The answer is the same whether or not the address has an account. */
export const resendVerification = (email: string) => raw('/auth-bff/resend-verification', { method: 'POST', body: JSON.stringify({ email }) });

export { safeNext } from './safe-next';
