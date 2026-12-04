'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { AGENT_STATUS_LABEL, DIRECTION_LABEL, SCRIPT_LANGUAGE_LABEL } from '@/lib/text';
import type { Agent, AgentSummary, AgentTemplate } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

function NewAgent({ templates }: { templates: AgentTemplate[] }) {
  const { base, path } = useWorkspace();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [template, setTemplate] = useState(templates[0]?.id ?? '');

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name'));
    void run(async () => {
      const made = await api<Agent>(`${base}/agents`, { method: 'POST', body: { template, name } });
      router.push(`${path}/agents/${made.id}`);
    });
  }

  return (
    <Panel title="New agent">
      <form onSubmit={submit} className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
        <Field label="Start from" hint={templates.find((t) => t.id === template)?.summary}>
          <select value={template} onChange={(e) => setTemplate(e.target.value)} className="control">
            {templates.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </Field>
        <Field label="Agent name"><input name="name" required minLength={2} maxLength={80} className="control" /></Field>
        <div className="sm:pt-[22px]"><Button type="submit" tone="primary" busy={busy}>Create agent</Button></div>
        {error && <div className="sm:col-span-3"><Notice tone="error">{error}</Notice></div>}
      </form>
    </Panel>
  );
}

export default function AgentsPage() {
  const { base, path, canManage } = useWorkspace();
  const load = useCallback(async () => {
    if (!canManage) return null;
    const [agents, templates] = await Promise.all([api<AgentSummary[]>(`${base}/agents`), api<AgentTemplate[]>(`${base}/agent-templates`)]);
    return { agents, templates };
  }, [base, canManage]);
  const { data, error } = useLoad(load);

  if (!canManage) return <Notice>Only owners and managers can set up agents.</Notice>;

  return (
    <>
      <PageHeader title="Agents" note="Write how each voice agent should behave. Agents call only after compliance approval, once calling is switched on." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          {data.agents.length === 0 ? <Notice>No agents yet.</Notice> : (
            <div className="panel overflow-x-auto">
              <table className="sheet">
                <thead><tr><th>Agent</th><th>Calls</th><th>Languages</th><th>Status</th></tr></thead>
                <tbody>
                  {data.agents.map((a) => (
                    <tr key={a.id} className={a.status === 'archived' ? 'text-muted' : undefined}>
                      <td><Link href={`${path}/agents/${a.id}`} className="link">{a.name}</Link></td>
                      <td>{DIRECTION_LABEL[a.direction]}</td>
                      <td>{a.languages.map((l) => SCRIPT_LANGUAGE_LABEL[l]).join(', ')}</td>
                      <td>{AGENT_STATUS_LABEL[a.status]}{a.publishedVersion ? ` · v${a.publishedVersion}` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <NewAgent templates={data.templates} />
        </div>
      )}
    </>
  );
}
