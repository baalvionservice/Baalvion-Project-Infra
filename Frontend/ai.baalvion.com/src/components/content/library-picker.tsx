'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Upload } from 'lucide-react';
import { api } from '@/lib/api/client';
import { uploadFile } from '@/lib/upload';
import type { LibraryFile } from '@/lib/studio-types';
import { Button, Dialog, ErrorState, LoadingState, cn } from '@/components/ui';
import { FilePreview } from './file-preview';

export function LibraryPicker({ workspaceId, open, onClose, onPick, kinds, selected = [], multiple = false }: {
  workspaceId: string; open: boolean; onClose: () => void; onPick: (files: LibraryFile[]) => void;
  kinds?: LibraryFile['kind'][]; selected?: string[]; multiple?: boolean;
}) {
  const [files, setFiles] = useState<LibraryFile[] | null>(null);
  const [chosen, setChosen] = useState<LibraryFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await api.get<{ items: LibraryFile[] }>(`/workspaces/${workspaceId}/files?limit=100`);
    if (r.ok) setFiles(r.data.items); else setError(r.error.message);
  }, [workspaceId]);
  useEffect(() => { if (open) { setChosen([]); setError(null); void load(); } }, [open, load]);

  const usable = (files ?? []).filter((f) => !kinds || kinds.includes(f.kind));
  const toggle = (f: LibraryFile) => {
    if (!multiple) { onPick([f]); onClose(); return; }
    setChosen((c) => (c.some((x) => x.id === f.id) ? c.filter((x) => x.id !== f.id) : [...c, f]));
  };

  async function add(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const r = await uploadFile<LibraryFile>(`/workspaces/${workspaceId}/files`, file);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    await load();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Choose from the library" wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button size="sm" variant="secondary" onClick={() => input.current?.click()} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload a file</Button>
          {multiple && <Button size="sm" disabled={!chosen.length} onClick={() => { onPick(chosen); onClose(); }}>Add {chosen.length || ''} selected</Button>}
        </div>
        <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,audio/*" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ''; }} />
        {error && <ErrorState title="Not done" message={error} />}
        {!files ? <LoadingState rows={2} /> : usable.length === 0 ? <p className="py-6 text-center text-sm text-muted">No suitable files yet. Upload one above.</p> : (
          <div className="grid max-h-[50vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
            {usable.map((f) => {
              const on = chosen.some((x) => x.id === f.id) || selected.includes(f.id);
              return (
                <button key={f.id} type="button" onClick={() => toggle(f)} title={f.title ?? f.name ?? f.kind} aria-pressed={on}
                  className={cn('focus-ring relative aspect-square overflow-hidden border', on ? 'border-accent' : 'border-line hover:border-line-strong')}>
                  <FilePreview file={f} />
                  {on && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center bg-accent text-on-accent"><Check className="h-3.5 w-3.5" /></span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
}
