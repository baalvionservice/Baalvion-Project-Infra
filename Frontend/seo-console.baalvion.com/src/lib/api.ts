'use client';

import { session } from './session';
import { chosenWorkspace } from './workspace';

export class ApiFailure extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export const SIGNED_OUT = 'seo-console:signed-out';

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  const workspace = chosenWorkspace();
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (workspace) headers['X-Workspace-Id'] = workspace;
  try {
    response = await session.authFetch(`/seo/v1${path}`, {
      method: options.method ?? 'GET',
      headers,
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
  const first = payload?.error?.details?.[0]?.message;
  throw new ApiFailure(first ?? payload?.error?.message ?? 'Something went wrong. Try again.', response.status);
}
