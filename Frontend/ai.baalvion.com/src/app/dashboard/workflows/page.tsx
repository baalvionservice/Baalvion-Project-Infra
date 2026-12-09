'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Plus, Workflow as WorkflowIcon } from 'lucide-react';
import { api } from '@/lib/api/client';
import { RUN_LABEL, RUN_TONE, STEP_LABEL, type RunSummary, type Template, type Workflow } from '@/lib/workflow-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { credits, relativeTime } from '@/lib/format';
import { WorkspaceGate } from '@/components/content/workspace-gate';
import { Badge, ButtonLink, EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/ui';

function Workflows({ ws }: { ws: Workspace }) {
  const base = `/workspaces/${ws.id}`;
  const writer = canWrite(ws);
  const [items, setItems] = useState<Workflow[] | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<Workflow[]>(`${base}/workflows`).then((r) => (r.ok ? setItems(r.data) : setError(r.error.message)));
    api.get<Template[]>(`${base}/workflow-templates`).then((r) => r.ok && setTemplates(r.data));
    api.get<RunSummary[]>(`${base}/runs?limit=10`).then((r) => r.ok && setRuns(r.data));
  }, [base]);

  if (error) return <ErrorState message={error} />;
  return (
    <>
      <PageHeader eyebrow="Automation" title="Workflows" description="Chain generation, review and publishing so you set it up once and run it again." actions={writer ? <ButtonLink href="/dashboard/workflows/new"><Plus className="h-4 w-4" /> New workflow</ButtonLink> : undefined} />
      {!items ? <LoadingState rows={3} /> : items.length === 0 ? (
        <EmptyState icon={<WorkflowIcon className="h-5 w-5" />} title="No saved workflows" body="Start from a ready-made one below, or build your own." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((w) => (
            <Link key={w.id} href={`/dashboard/workflows/${w.id}`} className="card p-5 hover:border-line-strong">
              <h2 className="heading text-base">{w.name}</h2>
              <p className="mt-2 text-sm text-muted">{w.definition.steps.length} steps · {w.runs} runs</p>
              <p className="mt-1 text-xs text-muted">Edited {relativeTime(w.updatedAt)}</p>
            </Link>
          ))}
        </div>
      )}

      {runs.length > 0 && (
        <section className="mt-8">
          <h2 className="heading mb-3 text-lg">Recent runs</h2>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {runs.map((r) => (
              <li key={r.id}><Link href={`/dashboard/workflows/runs/${r.id}`} className="focus-ring flex flex-wrap items-center gap-3 py-3 hover:bg-surface-2">
                <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
                <span className="text-muted">{r.spentCredits ? credits(r.spentCredits) : 'No credits'} · {relativeTime(r.createdAt)}</span>
                <Badge tone={RUN_TONE[r.status]}>{RUN_LABEL[r.status]}</Badge>
              </Link></li>
            ))}
          </ul>
        </section>
      )}

      {writer && (
        <section className="mt-8">
          <h2 className="heading mb-3 text-lg">Ready-made</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {templates.map((t) => (
              <Link key={t.id} href={`/dashboard/workflows/new?template=${t.id}`} className="card p-5 hover:border-accent/50">
                <p className="eyebrow">{t.audience === 'business' ? 'Business' : 'Creator'}</p>
                <h3 className="heading mt-1 text-base">{t.name}</h3>
                <p className="mt-2 text-sm text-muted">{t.description}</p>
                <p className="mt-3 text-xs text-muted">{t.definition.steps.map((s) => STEP_LABEL[s.type]).join(' → ')}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export default function WorkflowsPage() {
  return <WorkspaceGate>{(ws) => <Workflows ws={ws} />}</WorkspaceGate>;
}
