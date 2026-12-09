'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FolderOpen, Plus } from 'lucide-react';
import { api } from '@/lib/api/client';
import type { Project } from '@/lib/types';
import { useWorkspaces } from '@/lib/workspaces';
import { relativeTime } from '@/lib/format';
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Input, LoadingState, PageHeader, Select, Textarea, useToast } from '@/components/ui';

export default function ProjectsPage() {
  const toast = useToast();
  const { workspaces } = useWorkspaces();
  const teams = (workspaces ?? []).filter((w) => w.kind === 'team' && w.role !== 'viewer');
  const [items, setItems] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get<Project[]>('/projects').then((r) => (r.ok ? setItems(r.data) : setError(r.error.message))); }, []);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await api.post<Project>('/projects', { name: String(f.get('name')), description: String(f.get('description') || '') || undefined, workspaceId: String(f.get('workspace') || '') || undefined });
    setBusy(false);
    if (!r.ok) return toast('error', r.error.message);
    setItems((l) => [{ ...r.data, items: 0 }, ...(l ?? [])]);
    setOpen(false);
  }

  return (
    <>
      <PageHeader eyebrow="Projects" title="Projects" description="Group results by client, campaign or idea." actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> New project</Button>} />
      {error ? <ErrorState message={error} /> : !items ? <LoadingState rows={3} /> : items.length === 0 ? (
        <EmptyState icon={<FolderOpen className="h-5 w-5" />} title="No projects yet" body="Create a project, then add results to it from the studio or your history." action={<Button size="sm" onClick={() => setOpen(true)}>Create a project</Button>} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((p) => (
            <Link key={p.id} href={`/dashboard/projects/${p.id}`} className="card p-5 transition-colors hover:border-line-strong">
              <FolderOpen className="h-5 w-5 text-accent" aria-hidden />
              <h2 className="heading mt-3 text-base">{p.name}</h2>
              {p.workspace && <Badge className="mt-2">Shared with {p.workspace.name}</Badge>}
              {p.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{p.description}</p>}
              <p className="mt-3 text-xs text-muted">{p.items} items · updated {relativeTime(p.updatedAt)}</p>
            </Link>
          ))}
        </div>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="New project">
        <form onSubmit={create} className="space-y-4">
          <Field label="Name" htmlFor="pn"><Input id="pn" name="name" required maxLength={120} /></Field>
          <Field label="Description (optional)" htmlFor="pd"><Textarea id="pd" name="description" maxLength={1000} rows={3} /></Field>
          {teams.length > 0 && (
            <Field label="Share with" htmlFor="pw">
              <Select id="pw" name="workspace" defaultValue=""><option value="">Only me</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
            </Field>
          )}
          <Button type="submit" loading={busy}>Create project</Button>
        </form>
      </Dialog>
    </>
  );
}
