'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ExportButton } from '@/components/admin/export-button';
import { useIdentity } from '@/lib/auth/identity';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td, usd } from '@/components/admin/table';
import { relativeTime } from '@/lib/format';
import { Badge, ErrorState, LoadingState, PageHeader, Select } from '@/components/ui';

interface J { id: string; user_id: string; api_key_id: string | null; model_id: string; status: string; estimated_credits: number; charged_credits: number | null; actual_cost_usd_micros: number | null; error_code: string | null; error_message: string | null; attempts: number; created_at: string }
interface Cost { basisUsdMicrosPerCredit: number; rows: { modelId: string; jobs: number; usdMicros: number; credits: number; billedUsdMicros: number | null; billedJobs: number }[] }

export default function AdminJobs() {
  const [status, setStatus] = useState('');
  const jobs = useAdmin<J[]>(`/jobs${status ? `?status=${status}` : ''}`);
  const roles = useIdentity().me?.roles ?? [];
  // Provider spend is finance information; support and moderators see the job list only.
  const costs = useAdmin<Cost>(roles.includes('admin') || roles.includes('finance') ? '/costs?days=30' : null);
  return (
    <>
      <PageHeader eyebrow="Admin" title="Generations" actions={<ExportButton kind="jobs" label="Export generations" />} />
      {costs.data && (
        <section className="mb-8">
          <h2 className="heading mb-3 text-lg">Provider cost by model, 30 days</h2>
          <Table head={['Model', 'Jobs', 'Estimated cost', 'Billed by fal', 'Credits charged', 'Revenue basis']} empty={!costs.data.rows.length}>
            {costs.data.rows.map((r) => (
              <tr key={r.modelId}><Td>{r.modelId}</Td><Td>{r.jobs}</Td><Td className="tabular-nums">{usd(r.usdMicros)}</Td><Td className="tabular-nums">{r.billedJobs ? <>{usd(r.billedUsdMicros)}<span className="block text-xs text-muted">{r.billedJobs} of {r.jobs} reconciled</span></> : <span className="text-muted">pending</span>}</Td><Td className="tabular-nums">{Number(r.credits).toLocaleString('en-IN')}</Td><Td className="tabular-nums text-muted">{usd(Number(r.credits) * costs.data!.basisUsdMicrosPerCredit)}</Td></tr>
            ))}
          </Table>
        </section>
      )}
      <div className="mb-4"><Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Filter by status"><option value="">All</option><option value="failed">Failed</option><option value="running">Running</option><option value="submitted">Submitted</option><option value="queued">Queued</option><option value="succeeded">Succeeded</option></Select></div>
      {jobs.error ? <ErrorState message={jobs.error} /> : !jobs.data ? <LoadingState rows={4} /> : (
        <Table head={['When', 'Model', 'User', 'Status', 'Credits', 'Cost', 'Error']} empty={!jobs.data.length}>
          {jobs.data.map((j) => (
            <tr key={j.id}>
              <Td className="whitespace-nowrap text-muted">{relativeTime(j.created_at)}</Td>
              <Td><Link href={`/admin/jobs/${j.id}`} className="font-medium underline-offset-2 hover:underline">{j.model_id}</Link>{j.api_key_id && <Badge className="ml-1">API</Badge>}</Td>
              <Td className="font-mono text-xs">{j.user_id.slice(0, 8)}</Td>
              <Td><Badge tone={j.status === 'succeeded' ? 'ok' : j.status === 'failed' ? 'danger' : 'neutral'}>{j.status}</Badge></Td>
              <Td className="tabular-nums">{j.charged_credits ?? j.estimated_credits}</Td>
              <Td className="tabular-nums text-muted">{usd(j.actual_cost_usd_micros)}</Td>
              <Td className="max-w-xs text-xs text-danger">{j.error_code}{j.error_message && <span className="block text-muted">{j.error_message}</span>}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
