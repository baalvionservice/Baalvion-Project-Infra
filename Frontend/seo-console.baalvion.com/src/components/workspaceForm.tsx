'use client';

import { Button, Field, Notice, Panel } from './ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/useLoad';
import { openWorkspace } from '@/lib/workspace';

export function WorkspaceForm() {
  const { busy, error, run } = useAction();
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim();
    void run(async () => openWorkspace((await api<{ id: string }>('/workspaces', { method: 'POST', body: { name } })).id));
  }
  return (
    <Panel title="Create your workspace" note="Your websites, issues and team are visible only to the people you invite." className="max-w-md">
      <form onSubmit={submit} className="space-y-4 p-5">
        <Field label="Business name"><input name="name" required minLength={2} maxLength={80} className="control" /></Field>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" tone="primary" busy={busy}>Create workspace</Button>
      </form>
    </Panel>
  );
}
