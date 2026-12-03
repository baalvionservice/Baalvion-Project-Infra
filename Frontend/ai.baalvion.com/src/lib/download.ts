'use client';

import { session } from '@/lib/auth/session';

// Files (PDF receipts, CSV exports, the data export) come through the BFF like everything else,
// so the session cookie and CSRF handling are the same; the response is saved, not rendered.
export async function download(path: string, fallbackName: string): Promise<{ ok: true } | { ok: false; message: string }> {
  let res: Response;
  try {
    res = await session.authFetch(`/ai/v1${path}`, { method: 'GET' });
  } catch {
    return { ok: false, message: 'Could not reach the server. Check your connection and try again.' };
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    return { ok: false, message: body?.error?.message ?? 'The download failed. Please try again.' };
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { ok: true };
}
