'use client';

import { useParams } from 'next/navigation';
import { useCallback } from 'react';
import { SEVERITIES, Tag } from '@/components/badges';
import { Ring, verdict } from '@/components/charts';
import { Loading, SignedIn } from '@/components/gate';
import { Button, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { howToFix } from '@/lib/checks';
import { BASE_PATH } from '@/lib/session';
import { checkName, date, number } from '@/lib/text';
import type { ClientReport } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

function Report() {
  const { id } = useParams<{ id: string }>();
  const { data: r, error } = useLoad(useCallback(() => api<ClientReport>(`/sites/${id}/report`), [id]));
  if (error) return <main className="mx-auto max-w-xl px-5 py-20"><Notice tone="error">{error}</Notice></main>;
  if (!r) return <main className="mx-auto max-w-xl px-5 py-20"><Loading /></main>;
  const colour = r.brand.color ?? '#4f3fd6';

  return (
    <main className="mx-auto max-w-3xl space-y-7 px-5 py-8 print:max-w-none print:py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <a className="link" href={`${BASE_PATH}/sites/${id}`}>Back to the website</a>
        <Button tone="primary" onClick={() => window.print()}>Save as PDF or print</Button>
      </div>
      <header className="border-t-8 pt-5" style={{ borderColor: colour }}>
        <p className="text-[18px] font-semibold text-ink">{r.brand.name}</p>
        <h1 className="mt-3 text-[28px] leading-tight">Website report: {r.site.name}</h1>
        <p className="text-muted">{r.site.url} · audit of {date(r.latest.finishedAt)}</p>
      </header>
      <section className="flex flex-wrap items-center gap-7 [break-inside:avoid]">
        <Ring score={r.latest.score} size={140} />
        <div>
          {r.latest.score !== null && <p className="text-[20px] font-semibold text-ink">{verdict(r.latest.score).word}</p>}
          <p>{number(r.latest.pagesChecked)} pages checked{r.latest.complete ? '' : ', part of the website'}.</p>
          {r.previous && <p>Previous audit, {date(r.previous.finishedAt)}: {r.previous.score ?? '—'}.</p>}
          <p className="text-[12.5px] text-muted">The score is our measure of the checks run, not a search engine’s.</p>
        </div>
      </section>
      <ul className="grid grid-cols-4 gap-3 [break-inside:avoid]">
        {SEVERITIES.map((s) => <li key={s} className="rounded-md border border-line bg-surface p-3"><Tag severity={s} /><p className="mt-1 text-[22px] font-semibold text-ink">{number(r.latest.counts?.[s] ?? 0)}</p></li>)}
      </ul>
      {r.fixed.length > 0 && (
        <section className="[break-inside:avoid]">
          <h2 className="text-[19px]">Fixed since the previous audit</h2>
          <ul className="mt-2 list-disc pl-5">{r.fixed.map((f) => <li key={f.checkId}>{checkName(f.checkId)}: {f.count}</li>)}</ul>
        </section>
      )}
      <section>
        <h2 className="text-[19px]">What to fix next</h2>
        {r.open.length === 0 ? <p className="mt-2">No open problems.</p> : (
          <ol className="mt-3 space-y-3">
            {r.open.map((g) => (
              <li key={`${g.checkId}-${g.severity}`} className="rounded-md border border-line bg-surface p-4 [break-inside:avoid]">
                <p className="flex flex-wrap items-center gap-2"><Tag severity={g.severity} /><span className="font-semibold text-ink">{checkName(g.checkId)}</span><span className="text-muted">{g.count} place{g.count === 1 ? '' : 's'}</span></p>
                <p className="mt-1">{g.message}</p>
                {howToFix(g.checkId) && <p className="mt-1"><span className="font-medium text-ink">Fix: </span>{howToFix(g.checkId)}</p>}
                <ul className="mt-1 break-all text-[12.5px] text-muted">{g.examples.map((u) => <li key={u}>{u}</li>)}</ul>
              </li>
            ))}
          </ol>
        )}
      </section>
      <footer className="border-t border-line pt-3 text-[12.5px] text-muted">Prepared by {r.brand.name}, {date(new Date().toISOString())}.</footer>
    </main>
  );
}

export default function ClientReportPage() {
  return <SignedIn><Report /></SignedIn>;
}
