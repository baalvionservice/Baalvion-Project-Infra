'use client';

import { createGatewaySession } from '@baalvion/auth-sdk';
import { configureApi } from '@/lib/api/client';

// Same-origin BFF path: the session lives in HttpOnly cookies and no token is ever readable here.
export const BFF = '/auth-bff';
export const session = createGatewaySession({ gatewayUrl: BFF });

// authFetch builds `<gatewayUrl>/api<path>`, so the base must not repeat /api.
configureApi({ baseUrl: '/ai/v1', fetchImpl: (input, init) => session.authFetch(input, init) });

export async function bff<T = unknown>(path: string, body: unknown): Promise<{ ok: boolean; status: number; data: T | null; message: string | null }> {
  try {
    const res = await fetch(`${BFF}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': session.getCsrfToken() },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data: json?.data ?? json, message: json?.error?.message ?? json?.message ?? null };
  } catch {
    return { ok: false, status: 0, data: null, message: 'Could not reach the server. Check your connection and try again.' };
  }
}
