'use client';

import Link from 'next/link';
import { Loading } from '@/components/gate';
import { Empty, Notice, PageHeader } from '@/components/ui';
import { useDesk } from '@/lib/desk';
import { formatDate, formatMoney } from '@/lib/text';

export default function Payments() {
  const { overview, error } = useDesk();
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!overview) return <Loading />;

  return (
    <>
      <PageHeader title="Payments received" note="The 50 most recent payments recorded. Each business page keeps its own full list." />
      <div className="panel">
        {overview.payments.length === 0 ? <Empty>No payment has been recorded yet.</Empty> : (
          <div className="relative overflow-x-auto">
            <table className="sheet">
              <thead><tr><th>Received</th><th>Business</th><th>Plan</th><th>Reference</th><th>Amount</th></tr></thead>
              <tbody>
                {overview.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap">{formatDate(p.receivedOn)}</td>
                    <td><Link href={`/businesses/${p.workspaceId}`} className="name hover:text-accent hover:underline">{p.name}</Link></td>
                    <td>{p.planName}</td>
                    <td className="break-all">{p.reference}</td>
                    <td className="whitespace-nowrap font-semibold text-ink">{formatMoney(p.currency, p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
