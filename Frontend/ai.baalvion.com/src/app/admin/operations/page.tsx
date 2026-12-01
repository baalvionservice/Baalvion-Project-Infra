'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td } from '@/components/admin/table';
import { relativeTime } from '@/lib/format';
import { RUN_LABEL, RUN_TONE, type RunStatus } from '@/lib/workflow-types';
import { Badge, Button, ErrorState, LoadingState, PageHeader, Select, useToast } from '@/components/ui';

interface Team { id: string; name: string; ownerId: string; members: number; monthlyCreditCap: number | null; credits30d: number; createdAt: string }
interface Run { id: string; name: string; status: RunStatus; userId: string; step: string | null; errorCode: string | null; createdAt: string }

export default function AdminOperations() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const teams = useAdmin<Team[]>('/teams');
  const runs = useAdmin<Run[]>(`/workflow-runs${status ? `?status=${status}` : ''}`);

  async function cancel(r: Run) {
    const reason = prompt('Why are you stopping this run? (logged)');
    if (!reason) return;
    const res = await api.post(`/admin/workflow-runs/${r.id}/cancel`, { reason });
    if (!res.ok) return toast('error', res.error.message);
    void runs.reload();
  }

  if (teams.error ?? runs.error) return <ErrorState message={(teams.error ?? runs.error)!} />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Teams and workflows" description="Run status only. Customers’ inputs and content are not shown here." />
      <section className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="heading text-lg">Workflow runs</h2>
          <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-52"><option value="">Every status</option>{Object.entries(RUN_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </div>
        {!runs.data ? <LoadingState rows={3} /> : (
          <Table head={['Started', 'Workflow', 'Customer', 'At step', 'Status', '']} empty={!runs.data.length}>
            {runs.data.map((r) => (
              <tr key={r.id}>
                <Td className="whitespace-nowrap text-muted">{relativeTime(r.createdAt)}</Td>
                <Td>{r.name}</Td>
                <Td><Link href={`/admin/users/${r.userId}`} className="font-mono text-xs hover:underline">{r.userId.slice(0, 8)}</Link></Td>
                <Td className="text-xs">{r.step ?? '—'}{r.errorCode && <span className="block font-mono text-danger">{r.errorCode}</span>}</Td>
                <Td><Badge tone={RUN_TONE[r.status]}>{RUN_LABEL[r.status]}</Badge></Td>
                <Td>{(r.status === 'running' || r.status === 'waiting_approval') && <Button size="sm" variant="danger" onClick={() => cancel(r)}>Stop</Button>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </section>
      <section>
        <h2 className="heading mb-3 text-lg">Teams</h2>
        {!teams.data ? <LoadingState rows={3} /> : (
          <Table head={['Team', 'Owner', 'Members', 'Monthly cap', 'Credits, 30 days', 'Created']} empty={!teams.data.length}>
            {teams.data.map((t) => (
              <tr key={t.id}>
                <Td>{t.name}</Td>
                <Td><Link href={`/admin/users/${t.ownerId}`} className="font-mono text-xs hover:underline">{t.ownerId.slice(0, 8)}</Link></Td>
                <Td>{t.members}</Td><Td>{t.monthlyCreditCap ?? 'None'}</Td><Td className="tabular-nums">{t.credits30d.toLocaleString('en-IN')}</Td>
                <Td className="text-muted">{relativeTime(t.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </>
  );
}
