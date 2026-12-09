'use client';

import { useState } from 'react';
import type { Overview } from '@/lib/types';
import { count } from '@/lib/text';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** The next round figure at or above the tallest day, so the grid lines read cleanly. */
function ceiling(max: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(max, 10)));
  return [1, 2, 4, 5, 10].map((step) => step * unit).find((value) => value >= max)!;
}

export function MinutesChart({ days }: { days: Overview['daily'] }) {
  const [shown, setShown] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.minutes), 0);

  if (max === 0) return <p className="px-5 py-10 text-center text-muted">No agent calls in the last 30 days. Minutes appear here once calls are made.</p>;

  const top = ceiling(max);
  const picked = shown === null ? null : days[shown]!;

  return (
    <div className="px-5 pb-4 pt-3">
      <p className="h-6 text-[13px] text-muted" aria-live="polite">
        {picked ? <><strong className="font-semibold text-ink">{count(picked.minutes, 'minute')}</strong> on {day(picked.day)}</> : 'Point at a day to read it.'}
      </p>
      <div className="mt-2 flex gap-3">
        <div aria-hidden="true" className="flex h-52 flex-col justify-between text-right text-[11px] leading-none text-muted">
          <span>{top.toLocaleString('en-GB')}</span><span>{(top / 2).toLocaleString('en-GB')}</span><span>0</span>
        </div>
        <div className="relative h-52 flex-1">
          <div aria-hidden="true" className="absolute inset-0 flex flex-col justify-between">
            <span className="border-t border-line" /><span className="border-t border-line" /><span className="border-t border-muted/50" />
          </div>
          <div className="relative flex h-full gap-[2px]" onMouseLeave={() => setShown(null)}>
            {days.map((d, i) => (
              <button
                key={d.day}
                type="button"
                aria-label={`${day(d.day)}: ${count(d.minutes, 'minute')}`}
                onMouseEnter={() => setShown(i)}
                onFocus={() => setShown(i)}
                onBlur={() => setShown(null)}
                className="flex h-full min-w-0 flex-1 items-end justify-center hover:bg-soft/60"
              >
                <span className="block w-full max-w-[18px] rounded-t-[4px] bg-accent" style={{ height: `${(d.minutes / top) * 100}%`, minHeight: d.minutes ? 3 : 0 }} />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="ml-9 mt-2 flex justify-between text-[11px] text-muted">
        <span>{day(days[0]!.day)}</span><span>{day(days[Math.floor(days.length / 2)]!.day)}</span><span>Today</span>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-[13px] font-medium text-accent">Show as a table</summary>
        <table className="sheet mt-2">
          <thead><tr><th>Day</th><th>Minutes</th></tr></thead>
          <tbody>{days.filter((d) => d.minutes).map((d) => <tr key={d.day}><td>{day(d.day)}</td><td>{d.minutes}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
