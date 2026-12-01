'use client';

import { useState } from 'react';
import { Box } from 'lucide-react';
import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { ReportQueue } from '@/components/admin/report-queue';
import { relativeTime } from '@/lib/format';
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Select, useToast } from '@/components/ui';

interface O { id: string; userId: string; kind: string; url: string | null; text: string | null; modelId: string; prompt: string | null; createdAt: string }

export default function AdminModeration() {
  const toast = useToast();
  const [kind, setKind] = useState('');
  const { data, error, reload } = useAdmin<O[]>(`/moderation/outputs${kind ? `?kind=${kind}` : ''}`);
  async function remove(o: O) {
    const reason = prompt('Why is this being removed? (logged)');
    if (!reason) return;
    const r = await api.post(`/admin/moderation/outputs/${o.id}/remove`, { reason });
    if (!r.ok) return toast('error', r.error.message);
    void reload();
  }
  return (
    <>
      <PageHeader eyebrow="Admin" title="Content moderation" description="The most recent results across all accounts. Removing one deletes the stored file and hides it from its owner. Suspend repeat offenders from their user page." />
      <ReportQueue />
      <h2 className="heading mb-3 text-lg">Latest results</h2>
      <div className="mb-4"><Select value={kind} onChange={(e) => setKind(e.target.value)} className="w-auto" aria-label="Filter by type"><option value="">All types</option><option value="image">Images</option><option value="video">Video</option><option value="audio">Audio</option><option value="model3d">3D</option><option value="text">Text</option></Select></div>
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={4} /> : data.length === 0 ? <EmptyState title="Nothing to review" /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((o) => (
            <figure key={o.id} className="card overflow-hidden">
              <div className="grid aspect-[4/3] place-items-center bg-surface-2">
                {o.kind === 'image' && o.url ? <img src={o.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  : o.kind === 'video' && o.url ? <video src={o.url} controls preload="metadata" className="h-full w-full bg-black" />
                  : o.kind === 'audio' && o.url ? <audio src={o.url} controls preload="none" className="w-11/12" />
                  : o.kind === 'model3d' ? <Box className="h-8 w-8 text-muted" /> : <p className="line-clamp-6 p-3 text-xs text-muted">{o.text}</p>}
              </div>
              <figcaption className="space-y-2 p-3 text-xs">
                <p className="line-clamp-2 text-muted">{o.prompt ?? '—'}</p>
                <div className="flex items-center justify-between"><span className="text-muted">{o.modelId} · {o.userId.slice(0, 8)} · {relativeTime(o.createdAt)}</span><Button variant="danger" size="sm" onClick={() => remove(o)}>Remove</Button></div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </>
  );
}
