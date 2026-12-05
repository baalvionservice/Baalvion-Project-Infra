'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { SEVERITIES, Tag } from './badges';
import { Loading } from './gate';
import { Button, Empty, Notice } from './ui';
import { api } from '@/lib/api';
import { checkName, date } from '@/lib/text';
import type { IssuePage } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

export function IssueList({ siteId, checkId, onClearCheck }: { siteId?: string; checkId?: string; onClearCheck?: () => void }) {
  const [status, setStatus] = useState('open');
  const [severity, setSeverity] = useState('');
  const [mine, setMine] = useState(false);
  const [page, setPage] = useState(1);
  const load = useCallback(() => {
    const q = new URLSearchParams({ status, page: String(page) });
    if (siteId) q.set('siteId', siteId);
    if (checkId) q.set('checkId', checkId);
    if (severity) q.set('severity', severity);
    if (mine) q.set('mine', '1');
    return api<IssuePage>(`/issues?${q}`);
  }, [siteId, checkId, status, severity, mine, page]);
  const { data, error } = useLoad(load);
  const filter = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => { set(e.target.value); setPage(1); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Status" className="control w-auto" value={status} onChange={filter(setStatus)}>
          <option value="open">Open</option><option value="fixed">Fixed</option><option value="ignored">Ignored</option>
        </select>
        <select aria-label="Severity" className="control w-auto" value={severity} onChange={filter(setSeverity)}>
          <option value="">All severities</option>
          {SEVERITIES.map((s) => <option key={s} value={s}>{checkName(s)}</option>)}
        </select>
        {checkId && <Button onClick={onClearCheck}>{checkName(checkId)} ✕</Button>}
        <label className="flex items-center gap-2"><input type="checkbox" checked={mine} onChange={(e) => { setMine(e.target.checked); setPage(1); }} /> Assigned to me</label>
        {data && <span className="ml-auto text-muted">{data.total} found</span>}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="panel overflow-x-auto">
          {data.items.length === 0 ? <Empty>No issues match.</Empty> : (
            <table className="sheet">
              <thead><tr><th>Severity</th><th>Issue</th><th>Page</th><th>Assigned</th><th>First seen</th></tr></thead>
              <tbody>
                {data.items.map((i) => (
                  <tr key={i.id}>
                    <td><Tag severity={i.severity} /></td>
                    <td><Link className="link" href={`/issues/${i.id}`}>{checkName(i.checkId)}</Link></td>
                    <td className="break-all">{!siteId && <span className="block font-medium text-ink">{i.siteName}</span>}{i.url}</td>
                    <td>{i.assigneeEmail ?? '—'}</td>
                    <td className="whitespace-nowrap">{date(i.firstSeenAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      {data && data.total > data.pageSize && (
        <div className="flex items-center gap-3">
          <Button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-muted">Page {page} of {Math.ceil(data.total / data.pageSize)}</span>
          <Button disabled={page * data.pageSize >= data.total} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
