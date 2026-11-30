'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, qs } from '@/lib/api/client';
import { ACTIVE_STATUSES, type Job } from '@/lib/types';
import { Button, ButtonLink, EmptyState, ErrorState, LoadingState, PageHeader, Select, useToast } from '@/components/ui';
import { JobCard } from '@/components/studio/job-card';
import { ProjectDialog } from '@/components/studio/project-dialog';

export default function HistoryPage() {
  const toast = useToast();
  const router = useRouter();
  const highlight = useSearchParams().get('job');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [items, setItems] = useState<Job[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [projectFor, setProjectFor] = useState<string | null>(null);

  const load = useCallback(async (before?: string) => {
    const r = await api.get<{ items: Job[]; nextCursor: string | null }>(`/generations${qs({ category, status, before, limit: 20 })}`);
    if (!r.ok) return setError(r.error.message);
    setItems((prev) => (before ? [...(prev ?? []), ...r.data.items] : r.data.items));
    setCursor(r.data.nextCursor);
  }, [category, status]);

  useEffect(() => { setItems(null); void load(); }, [load]);
  useEffect(() => { api.get<string[]>('/favorites/ids').then((r) => r.ok && setFavorites(new Set(r.data))); }, []);

  useEffect(() => {
    if (!items?.some((j) => ACTIVE_STATUSES.includes(j.status))) return;
    const t = setTimeout(() => void load(), 5000);
    return () => clearTimeout(t);
  }, [items, load]);

  useEffect(() => {
    if (highlight && items) document.getElementById(`job-${highlight}`)?.scrollIntoView({ block: 'center' });
  }, [highlight, items]);

  const favorite = async (id: string, on: boolean) => {
    const r = on ? await api.put(`/favorites/${id}`) : await api.delete(`/favorites/${id}`);
    if (!r.ok) return toast('error', r.error.message);
    setFavorites((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  };

  return (
    <>
      <PageHeader eyebrow="History" title="Everything you have made" description="Download links are refreshed each time this page loads." />
      <div className="mb-6 flex flex-wrap gap-2">
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto" aria-label="Filter by type">
          <option value="">All types</option><option value="image">Images</option><option value="video">Video</option><option value="audio">Audio</option><option value="3d">3D</option><option value="text">Writing</option>
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Filter by status">
          <option value="">Any status</option><option value="succeeded">Finished</option><option value="running">Generating</option><option value="failed">Failed</option><option value="canceled">Cancelled</option>
        </Select>
      </div>
      {error ? <ErrorState message={error} /> : !items ? <LoadingState rows={3} /> : items.length === 0 ? (
        <EmptyState title="Nothing matches" body={category || status ? 'Try a different filter.' : 'Your generations will be listed here.'} action={<ButtonLink href="/create" size="sm">Create something</ButtonLink>} />
      ) : (
        <div className="space-y-4">
          {items.map((j) => (
            <div key={j.id} id={`job-${j.id}`} className={highlight === j.id ? 'rounded-card ring-2 ring-accent' : undefined}>
              <JobCard job={j} favorites={favorites} onFavorite={favorite} onProject={setProjectFor}
                onReuse={(o) => router.push(`/create/image?model=flux-dev-i2i&image=output:${o.id}`)}
                onRegenerate={(job) => router.push(job.category === 'text' ? '/dashboard/write' : `/create/${job.category}?model=${job.model.id}${typeof job.params.prompt === 'string' ? `&prompt=${encodeURIComponent(job.params.prompt)}` : ''}`)}
                onDeleted={(oid) => setItems((list) => list!.map((x) => ({ ...x, outputs: x.outputs.filter((o) => o.id !== oid) })))}
                onCancel={async (job) => { const r = await api.post<Job>(`/generations/${job.id}/cancel`); if (!r.ok) return toast('error', r.error.message); void load(); }} />
            </div>
          ))}
          {cursor && <div className="text-center"><Button variant="secondary" onClick={() => load(cursor)}>Load more</Button></div>}
        </div>
      )}
      <ProjectDialog outputId={projectFor} onClose={() => setProjectFor(null)} />
    </>
  );
}
