'use client';

import { useEffect, useState } from 'react';
import { FolderPlus } from 'lucide-react';
import { api } from '@/lib/api/client';
import type { Project } from '@/lib/types';
import { Button, Dialog, ErrorState, Input, LoadingState, useToast } from '@/components/ui';

export function ProjectDialog({ outputId, onClose }: { outputId: string | null; onClose: () => void }) {
  const toast = useToast();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!outputId) return;
    setProjects(null);
    api.get<Project[]>('/projects').then((r) => (r.ok ? setProjects(r.data) : setError(r.error.message)));
  }, [outputId]);

  async function add(projectId: string, projectName: string) {
    setBusy(true);
    const r = await api.post(`/projects/${projectId}/items`, { outputId });
    setBusy(false);
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', `Added to ${projectName}`);
    onClose();
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const r = await api.post<Project>('/projects', { name: name.trim() });
    setBusy(false);
    if (!r.ok) return toast('error', r.error.message);
    await add(r.data.id, r.data.name);
    setName('');
  }

  return (
    <Dialog open={Boolean(outputId)} onClose={onClose} title="Add to project">
      {error ? <ErrorState message={error} /> : !projects ? <LoadingState rows={2} /> : (
        <div className="space-y-4">
          {projects.length > 0 && (
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {projects.map((p) => (
                <li key={p.id}>
                  <button type="button" disabled={busy} onClick={() => add(p.id, p.name)} className="focus-ring flex w-full items-center justify-between rounded-[3px] px-3 py-2.5 text-left text-sm hover:bg-surface-2">
                    <span>{p.name}</span><span className="text-xs text-muted">{p.items} items</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={create} className="flex gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New project name" maxLength={120} aria-label="New project name" />
            <Button type="submit" variant="secondary" loading={busy}><FolderPlus className="h-4 w-4" /> Create</Button>
          </form>
        </div>
      )}
    </Dialog>
  );
}
