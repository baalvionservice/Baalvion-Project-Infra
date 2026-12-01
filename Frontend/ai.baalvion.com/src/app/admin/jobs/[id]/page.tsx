'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Box } from 'lucide-react';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td, usd } from '@/components/admin/table';
import { date } from '@/lib/format';
import { Badge, ErrorState, LoadingState, PageHeader } from '@/components/ui';

interface Detail {
  job: { id: string; userId: string; apiKeyId: string | null; modelId: string; provider: string; providerModelId: string; providerRequestId: string | null; status: string;
    input: Record<string, unknown>; attempts: number; estimatedCredits: number; chargedCredits: number | null; estimatedCostUsdMicros: number | null; actualCostUsdMicros: number | null;
    errorCode: string | null; errorMessage: string | null; createdAt: string; submittedAt: string | null; completedAt: string | null; updatedAt: string };
  outputs: { id: string; kind: string; contentType: string | null; bytes: number | null; width: number | null; height: number | null; deletedAt: string | null; url: string | null }[];
  ledger: { entry_type: string; amount: number; balance_after: number; reason: string; created_at: string }[];
  webhookDeliveries: { event: string; status: string; attempts: number; last_status: number | null; last_error: string | null }[];
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN') : '—');

export default function AdminJobDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useAdmin<Detail>(`/jobs/${id}`);
  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState rows={4} />;
  const j = data.job;
  return (
    <>
      <Link href="/admin/jobs" className="focus-ring mb-4 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-muted hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5" /> Generations</Link>
      <PageHeader eyebrow="Generation" title={j.modelId} description={`${j.id} · user ${j.userId}${j.apiKeyId ? ' · via API' : ''}`} actions={<Badge tone={j.status === 'succeeded' ? 'ok' : j.status === 'failed' ? 'danger' : 'neutral'}>{j.status}</Badge>} />
      {j.errorCode && <div className="mb-6"><ErrorState title={j.errorCode} message={j.errorMessage ?? 'No further detail.'} /></div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <p className="eyebrow mb-3">Timeline and provider</p>
          <dl className="grid grid-cols-[9rem_1fr] gap-y-1.5 text-sm">
            <dt className="text-muted">Created</dt><dd>{when(j.createdAt)}</dd>
            <dt className="text-muted">Submitted</dt><dd>{when(j.submittedAt)}</dd>
            <dt className="text-muted">Completed</dt><dd>{when(j.completedAt)}</dd>
            <dt className="text-muted">Attempts</dt><dd>{j.attempts}</dd>
            <dt className="text-muted">Provider</dt><dd className="font-mono text-xs">{j.provider} · {j.providerModelId}</dd>
            <dt className="text-muted">Request id</dt><dd className="break-all font-mono text-xs">{j.providerRequestId ?? '—'}</dd>
            <dt className="text-muted">Credits</dt><dd>{j.chargedCredits ?? '—'} charged of {j.estimatedCredits} quoted</dd>
            <dt className="text-muted">Provider cost</dt><dd>{usd(j.actualCostUsdMicros)} actual · {usd(j.estimatedCostUsdMicros)} estimated</dd>
          </dl>
        </div>
        <div className="card p-5">
          <p className="eyebrow mb-3">Input</p>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{JSON.stringify(j.input, null, 2)}</pre>
        </div>
      </div>

      <h2 className="heading mb-3 mt-8 text-lg">Outputs</h2>
      {data.outputs.length === 0 ? <p className="text-sm text-muted">No outputs.</p> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.outputs.map((o) => (
            <figure key={o.id} className="card overflow-hidden">
              <div className="grid aspect-square place-items-center bg-surface-2">
                {o.deletedAt ? <span className="text-xs text-muted">Deleted {date(o.deletedAt)}</span>
                  : o.kind === 'image' && o.url ? <img src={o.url} alt="" className="h-full w-full object-cover" />
                  : o.kind === 'video' && o.url ? <video src={o.url} controls preload="metadata" className="h-full w-full bg-black" />
                  : o.kind === 'audio' && o.url ? <audio src={o.url} controls preload="none" className="w-11/12" />
                  : <Box className="h-8 w-8 text-muted" />}
              </div>
              <figcaption className="p-2 font-mono text-[0.7rem] text-muted">{o.kind} · {o.contentType ?? '—'}{o.width ? ` · ${o.width}×${o.height}` : ''}</figcaption>
            </figure>
          ))}
        </div>
      )}

      <h2 className="heading mb-3 mt-8 text-lg">Credit movements</h2>
      <Table head={['When', 'Type', 'Change', 'Balance after', 'Reason']} empty={!data.ledger.length}>
        {data.ledger.map((l, i) => <tr key={i}><Td className="text-muted">{when(l.created_at)}</Td><Td>{l.entry_type}</Td><Td className="tabular-nums">{l.amount}</Td><Td className="tabular-nums">{l.balance_after}</Td><Td>{l.reason}</Td></tr>)}
      </Table>

      {data.webhookDeliveries.length > 0 && (
        <>
          <h2 className="heading mb-3 mt-8 text-lg">Developer webhook deliveries</h2>
          <Table head={['Event', 'Status', 'Attempts', 'Last HTTP', 'Last error']}>
            {data.webhookDeliveries.map((d, i) => <tr key={i}><Td>{d.event}</Td><Td>{d.status}</Td><Td>{d.attempts}</Td><Td>{d.last_status ?? '—'}</Td><Td className="text-xs text-danger">{d.last_error ?? ''}</Td></tr>)}
          </Table>
        </>
      )}
    </>
  );
}
