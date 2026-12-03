'use client';

import { session } from '@/lib/auth/session';

// The file is the request body and its name a header; the server decides the type from the bytes.
export async function uploadFile<T>(path: string, file: File): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  const res = await session.authFetch(`/ai/v1${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name).slice(0, 120) },
    body: file,
  }).catch(() => null);
  if (!res) return { ok: false, message: 'Upload failed. Check your connection.' };
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) return { ok: false, message: json?.error?.message ?? 'That file could not be uploaded.' };
  return { ok: true, data: json.data as T };
}
