'use client';

import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td } from '@/components/admin/table';
import { useIdentity } from '@/lib/auth/identity';
import { date, relativeTime } from '@/lib/format';
import { Badge, Button, ErrorState, LoadingState, PageHeader, useToast } from '@/components/ui';

interface Key { id: string; userId: string; name: string; prefix: string; scopes: string[]; monthlyCreditLimit: number | null; lastUsedAt: string | null; createdAt: string; revokedAt: string | null; requests30d: number; credits30d: number }

export default function AdminApiKeys() {
  const toast = useToast();
  const { me } = useIdentity();
  const { data, error, reload } = useAdmin<Key[]>('/api-keys');
  const admin = me?.roles.includes('admin');

  async function revoke(k: Key) {
    const reason = prompt(`Revoke "${k.name}"? It stops working at once. Why?`)?.trim();
    if (!reason) return;
    const r = await api.post(`/admin/api-keys/${k.id}/revoke`, { reason });
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', 'Revoked');
    void reload();
  }

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState rows={4} />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Developer keys" description="Customers' API keys and what they used in the last 30 days. The keys themselves are not stored and cannot be shown." />
      <Table head={['Key', 'Owner', 'May', 'Requests', 'Credits', 'Last used', '']} empty={!data.length}>
        {data.map((k) => (
          <tr key={k.id}>
            <Td><p className="font-medium">{k.name} {k.revokedAt && <Badge tone="danger">Revoked</Badge>}</p><p className="font-mono text-xs text-muted">{k.prefix}… · {date(k.createdAt)}</p></Td>
            <Td><a href={`/admin/users?q=${k.userId}`} className="font-mono text-xs underline">{k.userId.slice(0, 8)}</a></Td>
            <Td className="text-xs text-muted">{k.scopes.join(', ')}{k.monthlyCreditLimit !== null && ` · ${k.monthlyCreditLimit}/month`}</Td>
            <Td className="tabular-nums">{k.requests30d.toLocaleString('en-IN')}</Td>
            <Td className="tabular-nums">{k.credits30d.toLocaleString('en-IN')}</Td>
            <Td className="whitespace-nowrap text-muted">{k.lastUsedAt ? relativeTime(k.lastUsedAt) : 'never'}</Td>
            <Td>{admin && !k.revokedAt && <Button size="sm" variant="ghost" onClick={() => revoke(k)}>Revoke</Button>}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
