'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Circle, Loader2, Pause, X, Minus } from 'lucide-react';
import { api } from '@/lib/api/client';
import { RUN_LABEL, RUN_TONE, STEP_LABEL, type Run } from '@/lib/workflow-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { credits } from '@/lib/format';
import { WorkspaceGate } from '@/components/content/workspace-gate';
import { FilePreview } from '@/components/content/file-preview';
import { Badge, Button, ButtonLink, ErrorState, LoadingState, Notice, PageHeader, cn, useToast } from '@/components/ui';

const ICON = { pending: Circle, running: Loader2, waiting: Pause, succeeded: Check, failed: X, skipped: Minus };
const TONE = { pending: 'border-line text-muted', running: 'border-iris text-iris', waiting: 'border-warn text-warn', succeeded: 'border-ok text-ok', failed: 'border-danger text-danger', skipped: 'border-line text-muted' };

function RunView({ ws, id }: { ws: Workspace; id: string }) {
  const toast = useToast();
  const base = `/workspaces/${ws.id}/runs/${id}`;
  const writer = canWrite(ws);
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api.get<Run>(base);
    if (r.ok) { setRun(r.data); setError(null); } else setError(r.error.message);
  }, [base]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (run?.status !== 'running') return;
    const t = setInterval(() => void load(), 3000);
    return () => clearInterval(t);
  }, [run?.status, load]);

  async function act(path: string, body?: unknown) {
    setBusy(true);
    const r = await api.post<Run>(`${base}/${path}`, body);
    setBusy(false);
    if (!r.ok) return toast('error', r.error.message);
    setRun(r.data);
  }

  if (error && !run) return <ErrorState message={error} />;
  if (!run) return <LoadingState rows={4} />;
  return (
    <>
      <Link href="/dashboard/workflows" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground"><ArrowLeft className="h-4 w-4" /> All workflows</Link>
      <PageHeader eyebrow="Run" title={run.name} description={`${run.spentCredits ? credits(run.spentCredits) : 'No credits'} used${run.maxCredits !== null ? ` of ${run.maxCredits} allowed` : ''}`}
        actions={<><Badge tone={RUN_TONE[run.status]}>{RUN_LABEL[run.status]}</Badge>{run.workflowId && <ButtonLink href={`/dashboard/workflows/${run.workflowId}`} variant="secondary" size="sm">Open workflow</ButtonLink>}</>} />
      <ol className="space-y-3">
        {run.steps.map((s) => {
          const Icon = ICON[s.status];
          return (
            <li key={s.position} className="card p-4">
              <div className="flex items-start gap-3">
                <span className={cn('grid h-8 w-8 shrink-0 place-items-center border', TONE[s.status])}><Icon className={cn('h-4 w-4', s.status === 'running' && 'animate-spin')} aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{s.name}<span className="sr-only">: {s.status}</span>{s.status === 'skipped' && <span className="ml-2 text-xs font-normal text-muted">Skipped: its condition was not met</span>}</p>
                  <p className="text-xs text-muted">{STEP_LABEL[s.type]}{s.attempt > 1 ? ` · attempt ${s.attempt}` : ''}</p>
                  {s.error && <p className="mt-2 text-sm text-danger">{s.error.message}</p>}
                  {s.text && <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words bg-surface-2 p-3 font-sans text-sm">{s.text}</pre>}
                  {s.previews.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{s.previews.filter((p) => p.url).map((p) => <div key={p.id} className="h-32 w-32 overflow-hidden border border-line"><FilePreview file={{ kind: p.kind, url: p.url! }} controls /></div>)}</div>}
                  {s.postId && <Link href={`/dashboard/social/posts/${s.postId}`} className="mt-2 inline-block text-sm text-accent underline-offset-4 hover:underline">Open the post</Link>}
                  {s.status === 'waiting' && (
                    <div className="mt-3 space-y-2">
                      <Notice tone="warn">{s.message || 'Check the results above, then continue or stop.'}</Notice>
                      {writer && <div className="flex gap-2"><Button size="sm" loading={busy} onClick={() => act('approve', { approved: true })}>Approve and continue</Button><Button size="sm" variant="danger" onClick={() => act('approve', { approved: false })}>Stop here</Button></div>}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {writer && (
        <div className="mt-5 flex gap-2">
          {run.status === 'failed' && <Button loading={busy} onClick={() => act('retry')}>Retry the failed step</Button>}
          {(run.status === 'running' || run.status === 'waiting_approval') && <Button variant="secondary" onClick={() => act('cancel')}>Cancel run</Button>}
        </div>
      )}
    </>
  );
}

export default function RunPage() {
  const { id } = useParams<{ id: string }>();
  return <WorkspaceGate>{(ws) => <RunView key={id} ws={ws} id={id} />}</WorkspaceGate>;
}
