'use client';

import Link from 'next/link';
import { Loading } from '@/components/gate';
import { Empty, Figures, Notice, PageHeader, Panel } from '@/components/ui';
import { useDesk } from '@/lib/desk';
import { count, formatDate, formatMoney, formatTotals } from '@/lib/text';

export default function StillToCollect() {
  const { overview, error } = useDesk();
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!overview) return <Loading />;

  return (
    <>
      <PageHeader title="Still to collect" note="Plans that are not paid in full. Record each payment when it reaches your bank. This site does not take money itself." />
      <div className="space-y-8">
        <Figures
          items={[
            { label: 'Still to collect', value: formatTotals(overview.outstandingTotals), note: count(overview.outstanding.length, 'plan') },
            { label: 'Received, last 12 months', value: formatTotals(overview.received) },
          ]}
        />
        <Panel title="Unpaid plans" note="Oldest first">
          {overview.outstanding.length === 0 ? <Empty>Every plan is paid in full.</Empty> : (
            <div className="relative overflow-x-auto">
              <table className="sheet">
                <thead><tr><th>Business</th><th>Plan</th><th>Started</th><th>Still due</th><th><span className="sr-only">Record</span></th></tr></thead>
                <tbody>
                  {overview.outstanding.map((o) => (
                    <tr key={o.subscriptionId}>
                      <td className="name">{o.name}</td>
                      <td>{o.planName}</td>
                      <td className="whitespace-nowrap">{formatDate(o.startsOn)}</td>
                      <td className="whitespace-nowrap font-semibold text-ink">{formatMoney(o.currency, o.due)}</td>
                      <td className="text-right"><Link href={`/businesses/${o.workspaceId}`} className="link whitespace-nowrap">Record payment</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
