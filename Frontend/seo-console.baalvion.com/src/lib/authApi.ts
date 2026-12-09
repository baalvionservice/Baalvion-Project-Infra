'use client';

import { BFF } from './session';

/** The account calls that happen before there is a session. */
export async function authPost(path: string, body: unknown) {
  const response = await fetch(`${BFF}/auth/${path}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => null);
  if (response.ok) return payload;
  if (response.status === 429) throw new Error('Too many attempts. Wait a minute and try again.');
  const detail = payload?.error?.details?.fieldErrors;
  const first = detail && (Object.values(detail).flat()[0] as string | undefined);
  throw new Error(first ?? payload?.error?.message ?? 'That did not work. Try again shortly.');
}
