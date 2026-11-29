'use client';

import { useState } from 'react';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td } from '@/components/admin/table';
import { qs } from '@/lib/api/client';
import { relativeTime } from '@/lib/format';
import { Button, ErrorState, Input, LoadingState, PageHeader, Select } from '@/components/ui';

interface A { id: number; actor_user_id: string | null; action: string; target_type: string | null; target_id: string | null; details: Record<string, unknown>; created_at: string }

const AREAS = ['', 'credits.', 'payment.', 'provider.', 'model.', 'user.', 'moderation.', 'workspace.', 'post.', 'workflow', 'support.', 'privacy.', 'export.', 'api_key.', 'settings.'];

export default function AdminAudit() {
  const [action, setAction] = useState('');
  const [target, setTarget] = useState('');
  const [before, setBefore] = useState<number | undefined>(undefined);
  const { data, error } = useAdmin<A[]>(`/audit${qs({ action, targetId: target.trim(), before })}`);
  const reset = () => setBefore(undefined);
  return (
    <>
      <PageHeader eyebrow="Admin" title="Audit log" description="Append-only. Staff actions, money, permissions and workspace changes are recorded here." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Select aria-label="Area" value={action} onChange={(e) => { setAction(e.target.value); reset(); }} className="w-48">{AREAS.map((a) => <option key={a} value={a}>{a ? a.replace(/\.$/, '').replace('_', ' ') : 'Every action'}</option>)}</Select>
        <Input aria-label="Target id" placeholder="Target id" value={target} onChange={(e) => { setTarget(e.target.value); reset(); }} className="w-full sm:w-80" />
        {before !== undefined && <Button variant="secondary" size="sm" onClick={reset}>Back to newest</Button>}
      </div>
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={5} /> : (
        <>
          <Table head={['When', 'Actor', 'Action', 'Target', 'Details']} empty={!data.length}>
            {data.map((a) => (
              <tr key={a.id}>
                <Td className="whitespace-nowrap text-muted">{relativeTime(a.created_at)}</Td>
                <Td className="font-mono text-xs">{a.actor_user_id?.slice(0, 8) ?? 'system'}</Td>
                <Td className="font-mono text-xs">{a.action}</Td>
                <Td className="text-xs">{a.target_type}{a.target_id && <span className="block font-mono text-muted">{a.target_id.slice(0, 24)}</span>}</Td>
                <Td><code className="block max-w-md truncate font-mono text-[0.7rem] text-muted" title={JSON.stringify(a.details)}>{JSON.stringify(a.details)}</code></Td>
              </tr>
            ))}
          </Table>
          {data.length === 100 && <div className="mt-4"><Button variant="secondary" size="sm" onClick={() => setBefore(data[data.length - 1]!.id)}>Older entries</Button></div>}
        </>
      )}
    </>
  );
}
