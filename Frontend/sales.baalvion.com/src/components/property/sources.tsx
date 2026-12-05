'use client';

import { useCallback } from 'react';
import { Empty, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { SourceRow } from '@/lib/property';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const COLUMNS = [
  { key: 'buyers', label: 'Buyers' },
  { key: 'spokenTo', label: 'Spoken to' },
  { key: 'visitBooked', label: 'Visit booked' },
  { key: 'visited', label: 'Visited' },
  { key: 'bought', label: 'Bought' },
] as const;

export function Sources() {
  const { base } = useWorkspace();
  const { data, error } = useLoad(useCallback(() => api<SourceRow[]>(`${base}/property/sources`), [base]));
  return (
    <Panel title="Where your buyers come from" note="All time, not only the day above. Each person is counted once in each column.">
      {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
      {data && data.length === 0 && <Empty>No buyers yet.</Empty>}
      {data && data.length > 0 && (
        <>
          <ul className="divide-y divide-line sm:hidden">
            {data.map((row) => (
              <li key={row.source} className="px-5 py-3">
                <p className="break-words font-medium text-ink">{row.source}</p>
                <p className="text-[13px]">{COLUMNS.map((c) => `${c.label} ${row[c.key]}`).join(' · ')}</p>
              </li>
            ))}
          </ul>
          <div className="relative hidden overflow-x-auto sm:block">
            <table className="sheet">
              <thead><tr><th>Source</th>{COLUMNS.map((c) => <th key={c.key} className="text-right">{c.label}</th>)}</tr></thead>
              <tbody>
                {data.map((row) => (
                  <tr key={row.source}>
                    <td className="break-words font-medium text-ink">{row.source}</td>
                    {COLUMNS.map((c) => <td key={c.key} className="text-right tabular-nums">{row[c.key]}</td>)}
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
