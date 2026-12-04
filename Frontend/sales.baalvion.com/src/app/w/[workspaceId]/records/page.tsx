'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Notice, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { CALL_STATUS_LABEL, formatDuration, formatWhen } from '@/lib/text';
import type { CallRecord } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

interface Page {
  items: CallRecord[];
  total: number;
  pageSize: number;
}

export default function CallRecords() {
  const { workspace, base, path } = useWorkspace();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const load = useCallback(() => api<Page>(`${base}/calls?page=${page}${status ? `&status=${status}` : ''}`), [base, page, status]);
  const { data, error } = useLoad(load);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageHeader
        title="Call records"
        note="Results recorded on the call desk appear here. Agent calls will appear once a voice provider is connected."
        actions={
          <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="control w-48">
            <option value="">All statuses</option>
            {Object.entries(CALL_STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && data.total === 0 && <Notice>No calls to show.</Notice>}
      {data && data.total > 0 && (
        <>
          <div className="panel relative overflow-x-auto">
            <table className="sheet">
              <thead><tr><th>When</th><th>Person</th><th>Dialled by</th><th>Status</th><th>Length</th><th><span className="sr-only">Open</span></th></tr></thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id}>
                    <td className="whitespace-nowrap">{formatWhen(c.startedAt, workspace.timezone)}</td>
                    <td>{c.leadId ? <Link href={`${path}/leads/${c.leadId}`} className="link">{c.leadName ?? c.phone}</Link> : c.phone}</td>
                    <td>{c.source === 'manual' ? 'A person' : `${c.agentName} · v${c.agentVersion}`}</td>
                    <td>{CALL_STATUS_LABEL[c.status]}</td>
                    <td className="font-mono">{formatDuration(c.durationSeconds)}</td>
                    <td className="text-right"><Link href={`${path}/records/${c.id}`} className="link">Details</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-muted">{data.total} calls · page {page} of {pages}</p>
            <div className="flex gap-2">
              <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
