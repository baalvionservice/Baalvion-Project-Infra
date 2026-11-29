'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Music, X } from 'lucide-react';
import { api } from '@/lib/api/client';
import { session } from '@/lib/auth/session';
import type { Job, Upload } from '@/lib/types';
import { cn } from '@/components/ui';

export interface MediaValue { type: 'upload' | 'output'; id: string; preview?: string; label?: string }

async function uploadFile(file: File): Promise<{ ok: true; data: Upload } | { ok: false; message: string }> {
  const res = await session.authFetch('/ai/v1/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name).slice(0, 120) },
    body: file,
  }).catch(() => null);
  if (!res) return { ok: false, message: 'Upload failed. Check your connection.' };
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) return { ok: false, message: json?.error?.message ?? 'That file could not be uploaded.' };
  return { ok: true, data: json.data };
}

export function MediaPicker({ kind, label, value, onChange, signedIn }: { kind: 'image' | 'audio'; label: string; value: MediaValue | null; onChange: (v: MediaValue | null) => void; signedIn: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<MediaValue[]>([]);

  useEffect(() => {
    if (!signedIn || kind !== 'image') return;
    (async () => {
      const [ups, gens] = await Promise.all([
        api.get<Upload[]>('/uploads?kind=image'),
        api.get<{ items: Job[] }>('/generations?category=image&status=succeeded&limit=8'),
      ]);
      const items: MediaValue[] = [];
      if (gens.ok) for (const j of gens.data.items) for (const o of j.outputs) if (o.kind === 'image' && o.url) items.push({ type: 'output', id: o.id, preview: o.url, label: j.model.name });
      if (ups.ok) for (const u of ups.data) items.push({ type: 'upload', id: u.id, preview: u.url, label: u.name ?? 'Upload' });
      setRecent(items.slice(0, 12));
    })();
  }, [kind, signedIn]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const r = await uploadFile(file);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    onChange({ type: 'upload', id: r.data.id, preview: r.data.kind === 'image' ? r.data.url : undefined, label: r.data.name ?? file.name });
  }

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">{label}</p>
      {value ? (
        <div className="relative flex items-center gap-3 rounded-[3px] border border-line bg-surface p-2">
          {value.preview ? <img src={value.preview} alt="" className="h-16 w-16 rounded-[3px] object-cover" /> : <div className="grid h-16 w-16 place-items-center rounded-[3px] bg-surface-2"><Music className="h-5 w-5 text-muted" /></div>}
          <p className="flex-1 truncate text-sm text-muted">{value.label ?? 'Selected file'}</p>
          <button type="button" onClick={() => onChange(null)} className="focus-ring rounded-[3px] p-1.5 text-muted hover:bg-surface-2 hover:text-foreground" aria-label="Remove"><X className="h-4 w-4" /></button>
        </div>
      ) : (
        <button type="button" disabled={!signedIn || busy} onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void onFile(e.dataTransfer.files[0]); }}
          className="focus-ring flex w-full flex-col items-center gap-2 rounded-[3px] border border-dashed border-line-strong px-4 py-6 text-sm text-muted transition-colors hover:border-accent hover:text-foreground disabled:opacity-60">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : kind === 'image' ? <ImagePlus className="h-5 w-5" /> : <Music className="h-5 w-5" />}
          {signedIn ? (kind === 'image' ? 'Drop an image or click to upload' : 'Drop an audio file or click to upload') : 'Sign in to upload'}
          <span className="text-xs text-muted/80">{kind === 'image' ? 'PNG, JPEG or WebP, up to 25 MB' : 'MP3, WAV, OGG or M4A, up to 25 MB'}</span>
        </button>
      )}
      <input ref={input} type="file" hidden accept={kind === 'image' ? 'image/png,image/jpeg,image/webp' : 'audio/*'} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
      {!value && recent.length > 0 && (
        <div className="mt-2">
          <p className="mb-1.5 text-xs text-muted">Or use a recent image</p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {recent.map((r) => (
              <button key={`${r.type}:${r.id}`} type="button" onClick={() => onChange(r)} className={cn('focus-ring h-14 w-14 shrink-0 overflow-hidden rounded-[3px] border border-line hover:border-accent')} title={r.label}>
                <img src={r.preview} alt="" className="h-full w-full object-cover" loading="lazy" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
