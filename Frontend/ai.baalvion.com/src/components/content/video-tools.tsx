'use client';

import { useEffect, useRef, useState } from 'react';
import { AudioLines, Plus, Scissors, X } from 'lucide-react';
import { api } from '@/lib/api/client';
import type { LibraryFile } from '@/lib/studio-types';
import type { Workspace } from '@/lib/workspaces';
import { Button, Field, Input, Notice, Select } from '@/components/ui';

interface Clip { start: number; end: number }
interface Task { id: string; status: 'queued' | 'running' | 'succeeded' | 'failed'; files: { id: string; name: string | null }[]; error: string | null }

const round = (n: number) => Math.round(n * 10) / 10;

// Cut pieces out of a video, in the shape a platform wants, or keep only its sound. The new files
// go into the library; the original is not changed.
export function VideoTools({ ws, file, onDone }: { ws: Workspace; file: LibraryFile; onDone: () => void }) {
  const base = `/workspaces/${ws.id}`;
  const player = useRef<HTMLVideoElement>(null);
  const [clips, setClips] = useState<Clip[]>([{ start: 0, end: 15 }]);
  const [aspect, setAspect] = useState('original');
  const [task, setTask] = useState<Task | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const busy = task?.status === 'queued' || task?.status === 'running';
  const set = (i: number, patch: Partial<Clip>) => setClips((c) => c.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const now = () => round(player.current?.currentTime ?? 0);
  const valid = clips.every((c) => c.start >= 0 && c.end > c.start && c.end - c.start <= 180);

  async function start(path: 'clips' | 'audio') {
    setError(null);
    setTask(null);
    const r = await api.post<Task>(`${base}/files/${file.id}/${path}`, path === 'clips' ? { clips, aspect } : {});
    if (!r.ok) return setError(r.error.message);
    let current = r.data;
    setTask(current);
    while (alive.current && (current.status === 'queued' || current.status === 'running')) {
      await new Promise((done) => { setTimeout(done, 2000); });
      const next = await api.get<Task>(`${base}/media-tasks/${current.id}`);
      if (!next.ok) return setError(next.error.message);
      current = next.data;
      if (alive.current) setTask(current);
    }
    if (current.status === 'succeeded') onDone();
  }

  return (
    <div className="space-y-3">
      <video ref={player} src={file.url} controls preload="metadata" className="max-h-72 w-full bg-black" />
      {clips.map((c, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <Field label="Start (seconds)" htmlFor={`start-${i}`}><Input id={`start-${i}`} type="number" min={0} step={0.1} value={c.start} onChange={(e) => set(i, { start: Number(e.target.value) })} className="w-28" /></Field>
          <Button type="button" size="sm" variant="ghost" onClick={() => set(i, { start: now() })}>Use playhead</Button>
          <Field label="End (seconds)" htmlFor={`end-${i}`}><Input id={`end-${i}`} type="number" min={0} step={0.1} value={c.end} onChange={(e) => set(i, { end: Number(e.target.value) })} className="w-28" /></Field>
          <Button type="button" size="sm" variant="ghost" onClick={() => set(i, { end: now() })}>Use playhead</Button>
          {clips.length > 1 && <Button type="button" size="sm" variant="ghost" aria-label={`Remove clip ${i + 1}`} onClick={() => setClips(clips.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>}
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        {clips.length < 10 && <Button type="button" size="sm" variant="ghost" onClick={() => setClips([...clips, { start: clips.at(-1)!.end, end: clips.at(-1)!.end + 15 }])}><Plus className="h-4 w-4" /> Another clip</Button>}
        <Field label="Shape" htmlFor="clip-aspect"><Select id="clip-aspect" value={aspect} onChange={(e) => setAspect(e.target.value)} className="w-40"><option value="original">As it is</option><option value="9:16">Tall 9:16</option><option value="1:1">Square 1:1</option><option value="16:9">Wide 16:9</option></Select></Field>
      </div>
      {!valid && <p className="text-xs text-danger">Each clip needs an end after its start, and at most 180 seconds.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={!valid || busy} loading={busy} onClick={() => start('clips')}><Scissors className="h-4 w-4" /> Cut {clips.length === 1 ? 'clip' : `${clips.length} clips`}</Button>
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => start('audio')}><AudioLines className="h-4 w-4" /> Save the sound only</Button>
      </div>
      <p className="text-xs text-muted" aria-live="polite">{busy ? 'Working. You can keep this open or come back to the library later.' : 'Cutting costs no credits. The original file is kept.'}</p>
      {error && <Notice tone="warn">{error}</Notice>}
      {task?.status === 'failed' && <Notice tone="warn">{task.error}</Notice>}
      {task?.status === 'succeeded' && <Notice tone="ok">Added to your library: {task.files.map((f) => f.name ?? 'new file').join(', ')}.</Notice>}
    </div>
  );
}
