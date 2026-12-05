'use client';

import { useState } from 'react';
import { Button, Empty } from './ui';
import { downloadCsv } from '@/lib/csv';
import { number } from '@/lib/text';

type Value = string | number | null;

/** A searchable, sortable table with CSV export. */
export function DataTable({ head, rows, file, size = 25 }: { head: string[]; rows: Value[][]; file: string; size?: number }) {
  const [find, setFind] = useState('');
  const [sort, setSort] = useState<{ column: number; down: boolean } | null>(null);
  const [shown, setShown] = useState(size);
  const matched = rows.filter((r) => !find || r.some((c) => String(c ?? '').toLowerCase().includes(find.toLowerCase())));
  if (sort) matched.sort((a, b) => {
    const [x, y] = [a[sort.column] ?? '', b[sort.column] ?? ''];
    const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return sort.down ? -order : order;
  });
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <input aria-label="Search this table" placeholder="Search…" className="control max-w-xs" value={find} onChange={(e) => setFind(e.target.value)} />
        <span className="ml-auto text-muted">{number(matched.length)} rows</span>
        <Button disabled={!matched.length} onClick={() => downloadCsv(file, head, matched)}>Export CSV</Button>
      </div>
      {!matched.length ? <Empty>Nothing to show.</Empty> : (
        <div className="overflow-x-auto">
          <table className="sheet">
            <thead><tr>{head.map((h, i) => (
              <th key={h} aria-sort={sort?.column === i ? (sort.down ? 'descending' : 'ascending') : 'none'}>
                <button type="button" className="font-medium hover:text-ink" onClick={() => setSort({ column: i, down: sort?.column === i ? !sort.down : true })}>
                  {h}{sort?.column === i ? (sort.down ? ' ↓' : ' ↑') : ''}
                </button>
              </th>
            ))}</tr></thead>
            <tbody>{matched.slice(0, shown).map((r, n) => (
              <tr key={n}>{r.map((c, i) => <td key={head[i]} className="max-w-md break-words tabular-nums">{c === null || c === '' ? '—' : typeof c === 'number' ? number(c) : c}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {matched.length > shown && <div className="border-t border-line px-5 py-3"><Button onClick={() => setShown(shown + size)}>Show more</Button></div>}
    </div>
  );
}
