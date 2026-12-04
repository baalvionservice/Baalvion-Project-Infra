'use client';

import { useField } from '@/components/field/data';
import { Empty, Figures, PageHeader, Panel } from '@/components/ui';
import type { Customer } from '@/lib/types';

const thisMonth = (iso: string | null) => {
  if (!iso) return false;
  const then = new Date(iso);
  const now = new Date();
  return then.getMonth() === now.getMonth() && then.getFullYear() === now.getFullYear();
};

const tally = (list: Customer[]) => ({
  total: list.length,
  interested: list.filter((c) => c.status === 'interested').length,
  joined: list.filter((c) => c.status === 'joined').length,
});

export default function Results() {
  const { me, customers } = useField();
  const month = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const all = tally(customers);
  const areas = [...new Set([...(me.salesperson?.areas ?? []), ...customers.map((c) => c.area)])].sort((a, b) => a.localeCompare(b));

  return (
    <>
      <PageHeader title={me.salesperson ? 'My results' : 'Team results'} note={month} />
      <div className="space-y-8">
        <Figures
          items={[
            { label: 'Added this month', value: customers.filter((c) => thisMonth(c.createdAt)).length, note: 'New businesses on the list' },
            { label: 'Joined this month', value: customers.filter((c) => thisMonth(c.joinedAt)).length, note: 'Became customers' },
            { label: 'Interested now', value: all.interested, note: 'Waiting on a decision' },
            { label: 'Joined in all', value: all.joined, note: `of ${all.total} on the list` },
          ]}
        />
        <Panel title="By area">
          {areas.length === 0 ? <Empty>No areas yet.</Empty> : (
            <div className="relative overflow-x-auto">
              <table className="sheet">
                <thead><tr><th>Area</th><th>Businesses</th><th>Interested</th><th>Joined</th></tr></thead>
                <tbody>
                  {areas.map((area) => {
                    const row = tally(customers.filter((c) => c.area.toLowerCase() === area.toLowerCase()));
                    return <tr key={area}><td className="name">{area}</td><td>{row.total}</td><td>{row.interested}</td><td>{row.joined}</td></tr>;
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
