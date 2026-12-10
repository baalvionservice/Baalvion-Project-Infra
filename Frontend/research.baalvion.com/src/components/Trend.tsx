'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AuthError, authed } from '@/lib/auth';
import { ageText } from '@/lib/format';
import { useAuth } from './Auth';

interface Point { from: string; to: string; value: number | null }
interface Series { keyword: string; points: Point[]; weeks_with_data: number; peak: number; trend: 'rising' | 'declining' | 'steady' | 'unclear'; change_percent?: number; note: string }
interface Answer { cached: boolean; age_minutes: number; taken_at: string; keywords: string[]; series: Series[]; source: string; note: string }
interface Peek { saved: false; available: boolean }

const COLORS = ['var(--brand)', '#d97706', '#2563eb', '#9333ea', '#dc2626'];
const TREND = { rising: ['Rising', 'good'], declining: ['Declining', 'bad'], steady: ['Steady', ''], unclear: ['Not enough to say', ''] } as const;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** All lines share one 0 to 100 scale: they are relative to each other, so scaling each on its own would mislead. */
function Chart({ series }: { series: Series[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640; const H = 220; const L = 10; const R = 10; const T = 10; const B = 26;
  const n = series[0].points.length;
  const x = (i: number) => L + (n === 1 ? 0 : (i / (n - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / 100) * (H - T - B);
  const at = hover ?? n - 1;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Relative interest by week for ${series.map((s) => s.keyword).join(', ')}, over the last 12 months`} preserveAspectRatio="none" onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.round((((e.clientX - r.left) / r.width) * W - L) / ((W - L - R) / Math.max(1, n - 1))); setHover(Math.min(n - 1, Math.max(0, i))); }}>
        {[0, 50, 100].map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /></g>)}
        {series.map((s, k) => (
          <polyline key={s.keyword} fill="none" stroke={COLORS[k % COLORS.length]} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
            points={s.points.map((p, i) => (p.value === null ? null : `${x(i)},${y(p.value)}`)).filter(Boolean).join(' ')} />
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--muted)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
      </svg>
      <p className="note" style={{ marginTop: 8 }} aria-live="polite">
        Grid lines mark 0, 50 and 100. Week of {day(series[0].points[at].from)}: {series.map((s) => `${s.keyword} ${s.points[at].value ?? 'no data'}`).join(' · ')}
      </p>
    </div>
  );
}

/**
 * A 12-month trend for one keyword, or a comparison of up to five. Paid data, so it is only bought when the person presses the button;
 * a copy saved in the last week is shown straight away and costs nothing.
 */
export function Trend({ keywords, region, language, title = '12-month trend', button = 'Show 12-month trend', quietIfLocked = false }: { keywords: string[]; region: string; language: string; title?: string; button?: string; quietIfLocked?: boolean }) {
  const { status } = useAuth();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; plan?: boolean } | null>(null);
  const key = `${keywords.join('|')}|${region}|${language}`;
  const ask = useCallback((onlySaved: boolean) => authed<Answer | Peek>('/api/account/trends', { method: 'POST', body: JSON.stringify({ keywords, region, language, only_saved: onlySaved }) }), [keywords, region, language]);

  useEffect(() => {
    setAnswer(null); setProblem(null); setAvailable(null);
    if (status !== 'in') return;
    let live = true;
    // Looking for a saved copy never buys anything.
    ask(true).then((r) => { if (!live) return; if ('series' in r) setAnswer(r); else setAvailable(r.available); }, (err) => {
      if (!live) return;
      if (err instanceof AuthError && err.code === 'PLAN_REQUIRED') setProblem({ message: err.message, plan: true });
      else setAvailable(true);
    });
    return () => { live = false; };
  }, [key, status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function fetchIt() {
    setBusy(true); setProblem(null);
    try { setAnswer((await ask(false)) as Answer); } catch (err) { setProblem({ message: err instanceof Error ? err.message : 'That did not work.' }); }
    setBusy(false);
  }

  // A second trend box on the same page says nothing new when the plan does not include trends.
  if (status !== 'in' || (quietIfLocked && problem?.plan)) return null;
  return (
    <section aria-labelledby={`trend-${key}`} style={{ marginTop: 26 }}>
      <h2 id={`trend-${key}`} className="h4" style={{ marginTop: 0 }}>{title}</h2>
      {!answer && available === false && !problem && <p className="note">Trend data is not connected yet.</p>}
      {!answer && available !== false && !problem?.plan && (
        <>
          <p className="note">Relative interest on YouTube over the last 12 months, from Google Trends. {keywords.length > 1 ? `Compares ${keywords.join(', ')} on one scale.` : ''} Part of paid plans. A saved copy from the last 7 days is free to open; a new one is bought once and shared with everyone.</p>
          <p style={{ marginTop: 10 }}><button className="btn" onClick={fetchIt} disabled={busy || available === null}>{busy ? 'Getting the trend…' : button}</button></p>
        </>
      )}
      {problem && <p role="alert" className="alert warn" style={{ marginTop: 10 }}>{problem.message}{problem.plan && <> <Link href="/plan">See plans</Link></>}</p>}
      {answer && (
        <>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
            {answer.series.map((s, k) => (
              <span key={s.keyword} style={{ display: 'inline-flex', gap: 8, alignItems: 'center', padding: '6px 12px', border: `2px solid ${COLORS[k % COLORS.length]}`, borderRadius: 999, fontWeight: 600, overflowWrap: 'anywhere' }}>
                {s.keyword} <span className={`pill ${TREND[s.trend][1]}`}>{TREND[s.trend][0]}</span>
              </span>
            ))}
          </div>
          <Chart series={answer.series} />
          <ul style={{ marginTop: 10, paddingLeft: 18 }}>{answer.series.map((s) => <li key={s.keyword} className="note"><b>{s.keyword}</b>: {s.note}{s.change_percent !== undefined && s.trend !== 'unclear' ? ` (${s.change_percent > 0 ? '+' : ''}${s.change_percent}%)` : ''} Based on {s.weeks_with_data} weeks with data.</li>)}</ul>
          <p className="note" style={{ marginTop: 8 }}>{answer.note} {answer.source}. {answer.cached ? `Saved copy from ${ageText(answer.age_minutes)}.` : 'Checked just now.'}</p>
        </>
      )}
    </section>
  );
}
