'use client';

import { useCallback } from 'react';
import { Empty, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

interface Member {
  userId: string;
  name: string;
  role: 'owner' | 'manager' | 'sales';
  taken: number;
  closed: number;
  visitsBooked: number;
  holds: number;
  booked: number;
  requestsDone: number;
}

const COLUMNS = [
  { key: 'taken', label: 'Buyers taken' },
  { key: 'closed', label: 'Handovers closed' },
  { key: 'visitsBooked', label: 'Visits booked' },
  { key: 'holds', label: 'Homes held' },
  { key: 'booked', label: 'Bookings' },
  { key: 'requestsDone', label: 'After-sale done' },
] as const;

const ROLE = { owner: 'Owner', manager: 'Manager', sales: 'Salesperson' };

export function TeamResults() {
  const { base, canManage } = useWorkspace();
  const { data, error } = useLoad(useCallback(async () => (canManage ? api<Member[]>(`${base}/property/team`) : null), [base, canManage]));
  if (!canManage) return null;
  return (
    <Panel title="Results by person" note="All time. Counts what each person did in this account.">
      {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
      {data && data.length === 0 && <Empty>No team members yet.</Empty>}
      {data && data.length > 0 && (
        <>
          <ul className="divide-y divide-line sm:hidden">
            {data.map((m) => (
              <li key={m.userId} className="px-5 py-3">
                <p className="break-words font-medium text-ink">{m.name} <span className="text-[12.5px] font-normal text-muted">{ROLE[m.role]}</span></p>
                <p className="text-[13px]">{COLUMNS.map((c) => `${c.label} ${m[c.key]}`).join(' · ')}</p>
              </li>
            ))}
          </ul>
          <div className="relative hidden overflow-x-auto sm:block">
            <table className="sheet">
              <thead><tr><th>Person</th>{COLUMNS.map((c) => <th key={c.key} className="text-right">{c.label}</th>)}</tr></thead>
              <tbody>
                {data.map((m) => (
                  <tr key={m.userId}>
                    <td className="break-words font-medium text-ink">{m.name}<span className="block text-[12.5px] font-normal text-muted">{ROLE[m.role]}</span></td>
                    {COLUMNS.map((c) => <td key={c.key} className="text-right tabular-nums">{m[c.key]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );
}
