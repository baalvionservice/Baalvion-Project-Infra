'use client';

import { useId, useState } from 'react';

/* Small dependency-free SVG charts. A gap in the data (null) is drawn as a gap, never as zero. */

export interface Point { day: string; value: number | null }

const fmt = (n: number) => (Math.abs(n) >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function Sparkline({ values, tone = 'brand' }: { values: (number | null)[]; tone?: 'brand' | 'good' | 'bad' }) {
  const v = values.filter((x): x is number => x != null);
  if (v.length < 2) return <span className="spark-none" aria-label="Not enough checks yet">—</span>;
  const w = 84; const h = 26; const lo = Math.min(...v); const hi = Math.max(...v); const span = hi - lo || 1;
  const pts = v.map((x, i) => `${((i / (v.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((x - lo) / span) * (h - 6)).toFixed(1)}`).join(' ');
  return (
    <svg className={`spark ${tone}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Trend over ${v.length} checks, from ${v[0]} to ${v[v.length - 1]}`}>
      <polyline points={pts} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Line/area chart with a hover read-out. `empty` explains why there is nothing to draw. */
export function LineChart({ data, label, empty, unit = '', bridge = false, zero = true }: { data: Point[]; label: string; empty: string; unit?: string; bridge?: boolean; zero?: boolean }) {
  const gid = useId();
  const [hover, setHover] = useState<number | null>(null);
  const real = data.filter((p) => p.value != null);
  if (real.length === 0) return <div className="chart-empty">{empty}</div>;
  const W = 640; const H = 190; const L = 40; const R = 10; const T = 10; const B = 24;
  const vals = real.map((p) => p.value as number);
  let lo = zero ? Math.min(0, ...vals) : Math.max(0, Math.min(...vals) - 8); let hi = zero ? Math.max(...vals) : Math.min(100, Math.max(...vals) + 8); if (hi <= lo) hi = lo + 1;
  const x = (i: number) => L + (data.length === 1 ? 0 : (i / (data.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  // Break the line at gaps.
  const runs: { i: number; v: number }[][] = []; let cur: { i: number; v: number }[] = [];
  data.forEach((p, i) => { if (p.value == null && !bridge) { if (cur.length) runs.push(cur); cur = []; } else if (p.value != null) cur.push({ i, v: p.value }); });
  if (cur.length) runs.push(cur);
  const ticks = [lo, lo + (hi - lo) / 2, hi].filter((t, i, all) => all.findIndex((u) => fmt(u) === fmt(t)) === i); // a flat series would otherwise print the same label three times
  const every = Math.max(1, Math.ceil(data.length / 6));
  const h = hover != null ? data[hover] : null;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="none"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.round(((e.clientX - r.left) / r.width * W - L) / ((W - L - R) / Math.max(1, data.length - 1))); setHover(Math.min(data.length - 1, Math.max(0, i))); }}>
        <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--brand)" stopOpacity=".22" /><stop offset="1" stopColor="var(--brand)" stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 6} y={y(t) + 4} textAnchor="end" className="tick">{fmt(t)}</text></g>)}
        {data.map((p, i) => (i % every === 0 ? <text key={p.day} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i + every >= data.length ? "end" : "middle"} className="tick">{dayLabel(p.day)}</text> : null))}
        {runs.map((run, k) => run.length > 1 ? (
          <g key={k}>
            <path d={`M${x(run[0].i)},${y(lo)} ${run.map((r) => `L${x(r.i)},${y(r.v)}`).join(' ')} L${x(run[run.length - 1].i)},${y(lo)} Z`} fill={`url(#${gid})`} />
            <polyline points={run.map((r) => `${x(r.i)},${y(r.v)}`).join(' ')} className="line" fill="none" />
          </g>
        ) : <circle key={k} cx={x(run[0].i)} cy={y(run[0].v)} r="3.5" className="dot" />)}
        {h && h.value != null && hover != null && <><line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="cursor" /><circle cx={x(hover)} cy={y(h.value)} r="4" className="dot" /></>}
      </svg>
      <div className="chart-read" aria-live="polite">{h ? <><b>{dayLabel(h.day)}</b> {h.value == null ? 'no data' : `${h.value.toLocaleString('en-US')}${unit}`}</> : <span>Hover the chart for exact values</span>}</div>
    </div>
  );
}

/** Horizontal stacked bar, one segment per labelled count. */
export function Stack({ parts }: { parts: { label: string; value: number; tone: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (!total) return null;
  return (
    <div>
      <div className="stack" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}>
        {parts.filter((p) => p.value).map((p) => <i key={p.label} className={p.tone} style={{ width: `${(p.value / total) * 100}%` }} title={`${p.label}: ${p.value}`} />)}
      </div>
      <ul className="legend">{parts.filter((p) => p.value).map((p) => <li key={p.label}><i className={p.tone} />{p.label} <b>{p.value}</b></li>)}</ul>
    </div>
  );
}

export interface Series { key: string; label: string; color: string; unit?: string; data: Point[] }

/** Several metrics on one chart. Each line is scaled to its own range so they can share the space; the read-out gives the real values. */
export function MultiChart({ series, label, empty }: { series: Series[]; label: string; empty: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = series.filter((s) => s.data.some((p) => p.value != null));
  if (shown.length === 0) return <div className="chart-empty">{empty}</div>;
  const W = 640; const H = 210; const L = 12; const R = 12; const T = 12; const B = 24;
  const n = shown[0].data.length;
  const x = (i: number) => L + (n === 1 ? 0 : (i / (n - 1)) * (W - L - R));
  const scaled = shown.map((s) => {
    const v = s.data.map((p) => p.value).filter((q): q is number => q != null);
    const lo = Math.min(0, ...v); const hi = Math.max(...v, lo + 1);
    return { ...s, y: (val: number) => T + (1 - (val - lo) / (hi - lo)) * (H - T - B) };
  });
  const every = Math.max(1, Math.ceil(n / 6));
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="none" onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.round((((e.clientX - r.left) / r.width) * W - L) / ((W - L - R) / Math.max(1, n - 1))); setHover(Math.min(n - 1, Math.max(0, i))); }}>
        {[0, 0.5, 1].map((t) => <line key={t} x1={L} x2={W - R} y1={T + t * (H - T - B)} y2={T + t * (H - T - B)} className="grid" />)}
        {scaled.map((s) => (
          <polyline key={s.key} fill="none" stroke={s.color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
            points={s.data.map((p, i) => (p.value == null ? null : `${x(i)},${s.y(p.value)}`)).filter(Boolean).join(' ')} />
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="cursor" />}
      </svg>
      <div className="xlabels" aria-hidden="true">{shown[0].data.filter((_, i) => i % every === 0).map((p) => <span key={p.day}>{dayLabel(p.day)}</span>)}</div>
      <div className="chart-read" aria-live="polite">
        {hover != null
          ? <><b>{dayLabel(shown[0].data[hover].day)}</b>{shown.map((s) => <span key={s.key} className="read-item"><i style={{ background: s.color }} />{s.label} {s.data[hover].value == null ? 'no data' : `${(s.data[hover].value as number).toLocaleString('en-US')}${s.unit ?? ''}`}</span>)}</>
          : <span>Hover the chart for exact values. Each line is scaled to its own range.</span>}
      </div>
    </div>
  );
}
