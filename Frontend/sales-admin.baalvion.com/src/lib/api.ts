'use client';

import { session } from './session';

export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const SIGNED_OUT = 'sales-admin:signed-out';

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await session.authFetch(`/ai-sales/v1${path}`, {
      method: options.method ?? 'GET',
      headers: options.body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: 'no-store',
    });
  } catch {
    throw new ApiFailure('Could not reach the server. Check your connection and try again.', 0);
  }
  const payload = await response.json().catch(() => null);
  if (response.ok && payload?.success) return payload.data as T;
  if (response.status === 401) {
    window.dispatchEvent(new Event(SIGNED_OUT));
    throw new ApiFailure('Your session ended. Sign in again.', 401);
  }
  if (response.status === 429) throw new ApiFailure('Too many requests. Wait a minute and try again.', 429);
  throw new ApiFailure(payload?.error?.message ?? 'Something went wrong. Try again.', response.status, payload?.error?.details);
}
