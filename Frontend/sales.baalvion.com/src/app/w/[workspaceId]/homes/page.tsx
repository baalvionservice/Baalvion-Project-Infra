'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { ProjectHomes } from '@/components/property/project';
import { Button, Field, Notice, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { UNIT_STATUS_LABEL, type Home, type PropertyProject } from '@/lib/property';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

function NewProject({ onSaved }: { onSaved: () => Promise<void> }) {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const name = String(new FormData(element).get('name')).trim();
    void run(async () => {
      await api(`${base}/projects`, { method: 'POST', body: { name } });
      element.reset();
      await onSaved();
    });
  }

  return (
    <form onSubmit={add} className="panel flex flex-wrap items-end gap-3 p-4">
      <div className="min-w-0 flex-1 basis-56"><Field label="Add a project"><input name="name" required minLength={2} maxLength={120} placeholder="Name of the project" className="control" /></Field></div>
      <Button type="submit" busy={busy}>Add project</Button>
      {error && <div className="w-full"><Notice tone="error">{error}</Notice></div>}
    </form>
  );
}

export default function HomesPage() {
  const { base, canManage } = useWorkspace();
  const [status, setStatus] = useState('');
  const load = useCallback(async () => {
    const [projects, homes] = await Promise.all([api<PropertyProject[]>(`${base}/property/projects`), api<Home[]>(`${base}/property/homes`)]);
    return { projects, homes };
  }, [base]);
  const { data, error, reload } = useLoad(load);
  const shown = data?.homes.filter((h) => !status || h.status === status) ?? [];

  return (
    <>
      <PageHeader title="Homes" note="What you have to sell. The assistant tells callers only about free homes a manager has approved, at the price written here." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          {data.homes.length > 0 && (
            <div className="w-56">
              <Field label="Show">
                <select value={status} onChange={(e) => setStatus(e.target.value)} className="control">
                  <option value="">Every home</option>
                  {Object.entries(UNIT_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>
            </div>
          )}
          {data.projects.length === 0 && <Notice>No project yet. {canManage ? 'Add one below, then write down its homes.' : 'Ask a manager to add one.'}</Notice>}
          {data.projects.map((p) => <ProjectHomes key={p.id} project={p} homes={shown.filter((h) => h.projectId === p.id)} onChanged={reload} />)}
          {canManage && <NewProject onSaved={reload} />}
        </div>
      )}
    </>
  );
}
