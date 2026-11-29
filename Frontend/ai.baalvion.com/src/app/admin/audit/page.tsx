'use client';

import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td } from '@/components/admin/table';
import { relativeTime } from '@/lib/format';
import { ErrorState, LoadingState, PageHeader } from '@/components/ui';

interface A { id: number; actor_user_id: string | null; action: string; target_type: string | null; target_id: string | null; details: Record<string, unknown>; created_at: string }

export default function AdminAudit() {
  const { data, error } = useAdmin<A[]>('/audit');
  return (
    <>
      <PageHeader eyebrow="Admin" title="Audit log" description="Append-only. Every staff action, credit adjustment and refund is recorded here." />
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={5} /> : (
        <Table head={['When', 'Actor', 'Action', 'Target', 'Details']} empty={!data.length}>
          {data.map((a) => (
            <tr key={a.id}>
              <Td className="whitespace-nowrap text-muted">{relativeTime(a.created_at)}</Td>
              <Td className="font-mono text-xs">{a.actor_user_id?.slice(0, 8) ?? 'system'}</Td>
              <Td className="font-mono text-xs">{a.action}</Td>
              <Td className="text-xs">{a.target_type}{a.target_id && <span className="block font-mono text-muted">{a.target_id.slice(0, 24)}</span>}</Td>
              <Td><code className="block max-w-md truncate font-mono text-[0.7rem] text-muted">{JSON.stringify(a.details)}</code></Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
