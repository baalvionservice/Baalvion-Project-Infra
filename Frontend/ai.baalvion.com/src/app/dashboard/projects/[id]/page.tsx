'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Pencil, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, useToast } from '@/components/ui';
import { OutputGrid, type GridItem } from '@/components/dashboard/output-grid';

interface ProjectDetail { id: string; name: string; description: string | null; items: GridItem[]; can: { edit: boolean; delete: boolean } }

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const [p, setP] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api.get<ProjectDetail>(`/projects/${id}`).then((r) => (r.ok ? setP(r.data) : setError(r.error.message))); }, [id]);

  const remove = async (outputId: string) => {
    const r = await api.delete(`/projects/${id}/items/${outputId}`);
    if (!r.ok) return toast('error', r.error.message);
    setP((x) => x && { ...x, items: x.items.filter((i) => i.id !== outputId) });
  };
  const rename = async () => {
    const name = prompt('Project name', p!.name)?.trim();
    if (!name || name === p!.name) return;
    const r = await api.patch(`/projects/${id}`, { name });
    if (!r.ok) return toast('error', r.error.message);
    setP((x) => x && { ...x, name });
  };
  const del = async () => {
    if (!confirm('Delete this project? The results themselves stay in your history.')) return;
    const r = await api.delete(`/projects/${id}`);
    if (!r.ok) return toast('error', r.error.message);
    router.push('/dashboard/projects');
  };

  if (error) return <ErrorState message={error} />;
  if (!p) return <LoadingState rows={3} />;
  return (
    <>
      <PageHeader eyebrow="Project" title={p.name} description={p.description ?? undefined} actions={p.can.edit || p.can.delete ? <>
        {p.can.edit && <Button variant="secondary" size="sm" onClick={rename}><Pencil className="h-4 w-4" /> Rename</Button>}
        {p.can.delete && <Button variant="danger" size="sm" onClick={del}><Trash2 className="h-4 w-4" /> Delete project</Button>}
      </> : undefined} />
      {p.items.length === 0 ? <EmptyState title="This project is empty" body={p.can.edit ? 'Use the folder button on any result to add it here.' : 'Nothing has been added yet.'} />
        : <OutputGrid items={p.items} action={p.can.edit ? (it) => <button type="button" onClick={() => remove(it.id)} className="focus-ring rounded-md p-1.5 text-muted hover:text-foreground" aria-label="Remove from project"><X className="h-4 w-4" /></button> : undefined} />}
    </>
  );
}
