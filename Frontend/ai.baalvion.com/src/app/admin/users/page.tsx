'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ExportButton } from '@/components/admin/export-button';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td } from '@/components/admin/table';
import { date } from '@/lib/format';
import { Badge, ErrorState, Input, LoadingState, PageHeader } from '@/components/ui';

interface U { id: string; subject: string; displayName: string | null; status: string; createdAt: string; credits: number; jobs: number; plan: string }

export default function AdminUsers() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const { data, error } = useAdmin<U[]>(`/users${query ? `?q=${encodeURIComponent(query)}` : ''}`);
  return (
    <>
      <PageHeader eyebrow="Admin" title="Users" description="Search by account id or platform subject. Email addresses live in the identity service, not here." actions={<ExportButton kind="users" label="Export users" />} />
      <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }} className="mb-4"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Account id or subject" className="max-w-sm" aria-label="Search users" /></form>
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={4} /> : (
        <Table head={['Account', 'Plan', 'Credits', 'Generations', 'Status', 'Joined']} empty={!data.length}>
          {data.map((u) => (
            <tr key={u.id}>
              <Td><Link href={`/admin/users/${u.id}`} className="font-mono text-xs text-accent hover:underline">{u.id.slice(0, 8)}</Link> <span className="text-xs text-muted">sub {u.subject}</span></Td>
              <Td className="capitalize">{u.plan}</Td>
              <Td className="tabular-nums">{Number(u.credits).toLocaleString('en-IN')}</Td>
              <Td className="tabular-nums">{u.jobs}</Td>
              <Td><Badge tone={u.status === 'ACTIVE' ? 'ok' : 'danger'}>{u.status.toLowerCase()}</Badge></Td>
              <Td className="text-muted">{date(u.createdAt)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
