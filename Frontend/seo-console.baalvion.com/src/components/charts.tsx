'use client';

import { useState } from 'react';
import { number } from '@/lib/text';
import { STATUS, verdict } from '@/lib/verdict';
import type { Severity } from '@/lib/types';

export const SERIES = '#2a78d6';
export { STATUS, verdict };
export function Ring({ score, size = 140 }: { score: number | null; size?: number }) {
  const r = 42;
  const around = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={score === null ? 'No score yet' : `Score ${score} of 100`}>
      <circle cx="50" cy="50" r={r} fill="none" className="stroke-sand" strokeWidth="9" />
      {score !== null && <circle cx="50" cy="50" r={r} fill="none" stroke={verdict(score).colour} strokeWidth="9" strokeLinecap="round"
        strokeDasharray={`${(score / 100) * around} ${around}`} transform="rotate(-90 50 50)" />}
      <text x="50" y={score === null ? 56 : 54} textAnchor="middle" className="fill-ink text-[26px] font-semibold">{score ?? '—'}</text>
      {score !== null && <text x="50" y="68" textAnchor="middle" className="fill-muted text-[9px]">of 100</text>}
    </svg>
  );
}

/** One series over time, with a crosshair that reads out the day under the pointer. */
export function Trend({ label, points, max }: { label: string; points: { day: string; value: number }[]; max?: number }) {
  const [at, setAt] = useState<number | null>(null);
  if (!points.length) return <p className="px-5 py-6 text-muted">No {label.toLowerCase()} yet.</p>;
  const peak = max ?? Math.max(...points.map((p) => p.value), 1);
  const x = (i: number) => (points.length === 1 ? 300 : (i / (points.length - 1)) * 596 + 2);
  const y = (v: number) => 112 - (v / peak) * 104;
  const shown = points[at ?? points.length - 1]!;
  return (
    <figure className="px-5 py-4">
      <figcaption className="flex flex-wrap justify-between gap-2">
        <span className="font-semibold text-ink">{label}</span>
        <span className="text-muted" aria-live="polite">{shown.day}: <strong className="text-ink">{number(shown.value)}</strong></span>
      </figcaption>
      <div className="mt-3 flex gap-2">
        <div className="flex h-32 flex-col justify-between text-right text-[11px] text-muted"><span>{number(peak)}</span><span>0</span></div>
        <svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label={`${label} over time`} className="h-32 min-w-0 flex-1 touch-none"
          onPointerLeave={() => setAt(null)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setAt(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - box.left) / box.width) * (points.length - 1)))));
          }}>
          {[8, 60, 112].map((line) => <line key={line} x1="0" x2="600" y1={line} y2={line} className="stroke-line" vectorEffect="non-scaling-stroke" />)}
          {points.length > 1 && <>
            <polygon points={`${x(0)},112 ${points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} ${x(points.length - 1)},112`} fill={SERIES} opacity="0.1" />
            <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} fill="none" stroke={SERIES} strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </>}
          {at !== null && <line x1={x(at)} x2={x(at)} y1="8" y2="112" className="stroke-muted" vectorEffect="non-scaling-stroke" />}
          <line x1={x(at ?? points.length - 1)} x2={x(at ?? points.length - 1)} y1={y(shown.value)} y2={y(shown.value) + 0.01} stroke={SERIES} strokeWidth="9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className="flex justify-between pl-8 text-[11px] text-muted"><span>{points[0]!.day}</span>{points.length > 1 && <span>{points.at(-1)!.day}</span>}</div>
    </figure>
  );
}

export function Bars({ items }: { items: { label: string; value: number; colour?: string }[] }) {
  const peak = Math.max(...items.map((i) => i.value), 1);
  if (!items.length) return <p className="px-5 py-6 text-muted">Nothing to show.</p>;
  return (
    <ul className="space-y-3 p-5">
      {items.map((i) => (
        <li key={i.label} className="grid grid-cols-[minmax(7rem,11rem)_1fr_3.5rem] items-center gap-3" title={`${i.label}: ${number(i.value)}`}>
          <span className="truncate">{i.label}</span>
          <span className="h-2.5 rounded-r bg-sand"><span className="block h-full rounded-r" style={{ width: `${(i.value / peak) * 100}%`, background: i.colour ?? SERIES }} /></span>
          <span className="text-right font-semibold tabular-nums text-ink">{number(i.value)}</span>
        </li>
      ))}
    </ul>
  );
}
