'use client';

import { useCallback } from 'react';
import { Tag } from './badges';
import { Loading } from './gate';
import { useMe } from './me';
import { Button, Empty, Notice, Panel } from './ui';
import { api } from '@/lib/api';
import { howToFix } from '@/lib/checks';
import { checkName, date, number } from '@/lib/text';
import type { Plan, PlanAction } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const STEPS = ['Found by audits', 'Ranked here', 'You approve', 'You or your developer makes the change', 'The next audit confirms it', 'We show what moved'];
const EFFORT = { easy: 'Quick fix', medium: 'Some work', hard: 'Bigger job' } as const;

function Impact({ a }: { a: PlanAction }) {
  const i = a.impact;
  if (!i) return null;
  return (
    <div className="mt-2 space-y-1 text-[13px]">
      <p>Health score: {i.scoreBefore ?? '—'} when approved, {i.scoreAfter ?? '—'} when confirmed.</p>
      {i.search
        ? <p>Search results over {i.search.days} days: {number(i.search.clicksBefore)} clicks before, {number(i.search.clicksAfter)} after; {number(i.search.impressionsBefore)} impressions before, {number(i.search.impressionsAfter)} after.</p>
        : <p className="text-muted">Search results are compared once {28 - Math.min(28, i.waitedDays)} more days have passed, when Search Console is connected.</p>}
    </div>
  );
}

export function ActionPlan({ siteId }: { siteId: string }) {
  const { canWork } = useMe();
  const { data, error, reload } = useLoad(useCallback(() => api<Plan>(`/sites/${siteId}/plan`), [siteId]));
  const action = useAction();
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  const act = (run: () => Promise<unknown>) => void action.run(async () => { await run(); await reload(); });
  const live = data.actions.filter((a) => a.status === 'approved' || a.status === 'done');
  const finished = data.actions.filter((a) => a.status === 'verified');

  return (
    <div className="space-y-6">
      {action.error && <Notice tone="error">{action.error}</Notice>}
      <ol className="flex flex-wrap gap-2 text-[12.5px]">
        {STEPS.map((s, i) => <li key={s} className="rounded-full border border-line bg-surface px-3 py-1"><span className="font-semibold text-deep">{i + 1}</span> {s}</li>)}
      </ol>
      <Notice>This plan changes nothing on your website. A fixed problem does not promise a better ranking, so results are shown, not promised.</Notice>

      <Panel title="What to fix first" note={data.connected ? 'Ranked by how serious, how widespread and how many visitors arrive on the pages, against the work involved.' : 'Ranked by how serious and widespread, against the work involved. Connect Search Console to weigh pages by visitors too.'}>
        {data.proposals.length === 0 ? <Empty>Nothing waiting. Run an audit to find more.</Empty> : (
          <ol className="divide-y divide-line">
            {data.proposals.map((p, n) => (
              <li key={p.checkId} className="space-y-1.5 px-5 py-4">
                <p className="flex flex-wrap items-center gap-2"><span className="font-semibold text-deep">#{n + 1}</span><Tag severity={p.severity} /><span className="font-semibold text-ink">{checkName(p.checkId)}</span>
                  <span className="text-muted">{p.count} page{p.count === 1 ? '' : 's'} · {EFFORT[p.effort]}{p.arrivals !== null ? ` · ${number(p.arrivals)} visits a month` : ''}</span></p>
                <p>{p.message}</p>
                {howToFix(p.checkId) && <p><span className="font-medium text-ink">Fix: </span>{howToFix(p.checkId)}</p>}
                {p.examples.length > 0 && <ul className="break-all text-[12.5px] text-muted">{p.examples.map((u) => <li key={u}>{u}</li>)}</ul>}
                {canWork && <Button tone="primary" busy={action.busy} onClick={() => act(() => api(`/sites/${siteId}/plan/approve`, { method: 'POST', body: { checkId: p.checkId } }))}>Approve this fix</Button>}
              </li>
            ))}
          </ol>
        )}
      </Panel>

      {live.length > 0 && (
        <Panel title="Approved and waiting" note="Make the change, then run an audit. It is confirmed when the audit no longer finds the problem.">
          <ul className="divide-y divide-line">
            {live.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <span className="font-semibold text-ink">{checkName(a.checkId)}</span>
                <span className="text-muted">{a.status === 'done' ? `Marked done ${date(a.doneAt)}` : `Approved ${date(a.approvedAt)}`}</span>
                {canWork && <span className="ml-auto flex gap-2">
                  {a.status === 'approved' && <Button busy={action.busy} onClick={() => act(() => api(`/actions/${a.id}`, { method: 'PATCH', body: { status: 'done' } }))}>Mark as done</Button>}
                  <Button tone="danger" busy={action.busy} onClick={() => act(() => api(`/actions/${a.id}`, { method: 'PATCH', body: { status: 'dismissed' } }))}>Drop it</Button>
                </span>}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {finished.length > 0 && (
        <Panel title="Confirmed by an audit" note="Other changes happen too, so these figures show what moved, not what caused it.">
          <ul className="divide-y divide-line">
            {finished.map((a) => (
              <li key={a.id} className="px-5 py-4"><p className="font-semibold text-ink">{checkName(a.checkId)}<span className="ml-2 font-normal text-muted">confirmed {date(a.verifiedAt)}</span></p><Impact a={a} /></li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
