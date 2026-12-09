'use client';

import { useCallback, useState } from 'react';
import { Advice } from './advice';
import { SEVERITIES, Tag } from './badges';
import { Bars, Ring, STATUS, Trend, verdict } from './charts';
import { Empty, Panel } from './ui';
import { api } from '@/lib/api';
import { CATEGORIES, categoryOf, howToFix } from '@/lib/checks';
import { checkName, date, number } from '@/lib/text';
import type { Overview, Research, Severity } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

export function SiteOverview({ data, onCheck }: { data: Overview; onCheck: (checkId: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const siteId = data.site.id;
  const research = useLoad(useCallback(() => api<Research>(`/sites/${siteId}/research`), [siteId]));
  const { history, groups, pages } = data;
  const last = history.at(-1);
  const before = history.at(-2);
  if (!last) return <Panel title="Overview"><Empty>No finished audit yet. Press “Run audit” and this page fills in.</Empty></Panel>;
  const openCount = (s: Severity) => groups.filter((g) => g.severity === s).reduce((n, g) => n + g.count, 0);
  const change = (now: number, was?: number) => (was === undefined ? 'First audit' : now === was ? 'No change' : `${now > was ? '▲' : '▼'} ${Math.abs(now - was)} since the audit before`);
  const status = Object.entries(pages?.statusCounts ?? {});
  const colourFor = (code: string) => (/^2/.test(code) ? STATUS.good : /^3/.test(code) ? STATUS.medium : STATUS.critical);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <Panel title="Site health">
          <div className="flex flex-col items-center gap-1 p-5 text-center">
            <Ring score={last.score} />
            {last.score !== null && <p className="font-semibold text-ink">{verdict(last.score).word}</p>}
            <p className="text-[12.5px] text-muted">{last.score !== null && change(last.score, before?.score ?? undefined)}</p>
            <p className="mt-2 text-[12px] text-muted">Our own score: each page starts at 100 and loses 50, 25, 5 or 2 points per critical, high, medium or low finding. It is not a Google score.</p>
          </div>
        </Panel>
        <div className="space-y-5">
          <dl className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {SEVERITIES.map((s) => (
              <div key={s} className="panel border-t-4 px-5 py-4" style={{ borderTopColor: STATUS[s] }}>
                <dt className="capitalize text-muted">{s} issues</dt>
                <dd className="text-[30px] font-semibold text-ink">{number(openCount(s))}</dd>
                <dd className="text-[12px] text-muted">{last.counts ? change(last.counts[s], before?.counts?.[s]) : ''}</dd>
              </div>
            ))}
          </dl>
          <Panel title="Health over time">
            <Trend label="Score" max={100} points={history.filter((h) => h.score !== null).map((h) => ({ day: date(h.finishedAt), value: h.score! }))} />
          </Panel>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Open issues by area">
          <Bars items={CATEGORIES.map((c) => ({ label: c, value: groups.filter((g) => categoryOf(g.checkId) === c).reduce((n, g) => n + g.count, 0) }))} />
        </Panel>
        <Panel title="Crawl results" note={`${number(last.pagesChecked)} pages checked on ${date(last.finishedAt)}${last.complete ? '' : ' (part of the site only)'}`}>
          <Bars items={status.map(([code, value]) => ({ label: /^\d/.test(code) ? `HTTP ${code}` : code, value: Number(value), colour: colourFor(code) }))} />
        </Panel>
      </div>
      <Panel title="What to fix first" note="Most serious first, then most widespread">
        {groups.length === 0 ? <Empty>No open issues.</Empty> : (
          <ul className="divide-y divide-line">
            {groups.map((g) => {
              const key = `${g.checkId}-${g.severity}`;
              return (
                <li key={key} className="px-5 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Tag severity={g.severity} />
                    <button type="button" aria-expanded={open === key} className="flex-1 text-left font-semibold text-ink hover:text-accent" onClick={() => setOpen(open === key ? null : key)}>
                      {checkName(g.checkId)} <span className="font-normal text-muted">· {categoryOf(g.checkId)}</span>
                    </button>
                    <button type="button" className="link" onClick={() => onCheck(g.checkId)}>{number(g.count)} {g.count === 1 ? 'issue' : 'issues'}</button>
                  </div>
                  {open === key && (
                    <div className="mt-2 space-y-1 rounded-md bg-sand px-4 py-3">
                      <p><strong className="text-ink">Why:</strong> {g.message}</p>
                      {howToFix(g.checkId) && <p><strong className="text-ink">How to fix:</strong> {howToFix(g.checkId)}</p>}
                      <Advice siteId={siteId} checkId={g.checkId} research={research.data} onSaved={research.reload} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
