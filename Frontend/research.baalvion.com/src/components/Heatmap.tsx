'use client';

import { useState } from 'react';
import type { Heatmap as Data } from '@/lib/api';

const BLOCK = 3;
const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;
const CONF = { none: 'Not enough videos', low: 'Low confidence', medium: 'Medium confidence', high: 'High confidence' } as const;

/** When winning videos were published, by day and 3-hour block. Long videos and Shorts are never mixed. */
export function Heatmap({ data, start = 'long' }: { data: Data; start?: 'long' | 'shorts' }) {
  const [kind, setKind] = useState<'long' | 'shorts'>(start);
  const side = data[kind];
  // Added up into 3-hour blocks: a search has a few dozen videos, so hour-by-hour cells would be mostly empty.
  const blocks = side.grid ? side.grid.map((day) => Array.from({ length: 24 / BLOCK }, (_, b) => day.slice(b * BLOCK, b * BLOCK + BLOCK).reduce((n, v) => n + v, 0))) : null;
  const top = blocks ? Math.max(1, ...blocks.flat()) : 1;
  return (
    <section aria-labelledby="heat-h" style={{ marginTop: 22 }}>
      <h3 id="heat-h" style={{ fontSize: 18, marginTop: 0 }}>Week by hour</h3>
      <div className="seg" role="group" aria-label="Kind of video" style={{ marginTop: 8 }}>
        <button type="button" aria-pressed={kind === 'long'} onClick={() => setKind('long')}>Long videos</button>
        <button type="button" aria-pressed={kind === 'shorts'} onClick={() => setKind('shorts')}>Shorts</button>
      </div>
      {!blocks ? (
        <p className="note" style={{ marginTop: 12 }}>Only {side.sample} winning {kind === 'long' ? 'long videos' : 'Shorts'} in this snapshot; at least 8 are needed to draw this.</p>
      ) : (
        <>
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="heat" aria-label={`Winning ${kind === 'long' ? 'long videos' : 'Shorts'} by day and hour`}>
              <thead><tr><th scope="col">Day</th>{blocks[0].map((_, b) => <th scope="col" key={b} className="num">{hourLabel(b * BLOCK)}</th>)}</tr></thead>
              <tbody>
                {blocks.map((day, d) => (
                  <tr key={d}>
                    <th scope="row">{data.days[d].slice(0, 3)}</th>
                    {day.map((n, b) => (
                      <td key={b} className="num" title={`${data.days[d]} ${hourLabel(b * BLOCK)} to ${hourLabel(b * BLOCK + BLOCK)}: ${n} ${n === 1 ? 'video' : 'videos'}`} style={{ background: n ? `color-mix(in srgb, var(--brand) ${Math.round(20 + (n / top) * 70)}%, transparent)` : undefined, color: n && n / top > 0.55 ? 'var(--on-brand)' : undefined }}>{n || ''}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note" style={{ marginTop: 10 }}>{side.sample} winning videos. {CONF[side.confidence]}. Each box is a 3-hour block starting at the time shown.</p>
        </>
      )}
      <p className="note" style={{ marginTop: 6 }}>{data.note}</p>
    </section>
  );
}
