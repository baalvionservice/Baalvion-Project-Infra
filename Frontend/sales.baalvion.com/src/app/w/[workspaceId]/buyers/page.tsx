'use client';

import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { HandoverRow, RankedRow } from '@/components/property/rows';
import { Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { RankedBuyer, WaitingHandover } from '@/lib/property';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export default function BuyersPage() {
  const { base } = useWorkspace();
  const load = useCallback(async () => {
    const [handovers, ranked] = await Promise.all([
      api<WaitingHandover[]>(`${base}/property/handoffs`),
      api<RankedBuyer[]>(`${base}/property/priority`),
    ]);
    return { handovers, ranked };
  }, [base]);
  const { data, error, reload } = useLoad(load);
  const waiting = data?.handovers.filter((h) => h.status !== 'done') ?? [];
  const closed = data?.handovers.filter((h) => h.status === 'done') ?? [];

  return (
    <>
      <PageHeader title="Who to ring" note="Buyers waiting for a salesperson, then everyone else in order of promise. Each place comes with its reasons." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          <Panel title="Waiting for your salespeople">
            {waiting.length === 0 ? <Empty>Nobody is waiting to be taken over.</Empty> : (
              <ul className="divide-y divide-line">{waiting.map((h) => <HandoverRow key={h.id} handover={h} onChanged={reload} />)}</ul>
            )}
          </Panel>
          <Panel title="Most promising buyers" note="Counted from what each buyer has said and done. It is a guide, not a promise.">
            {data.ranked.length === 0 ? <Empty>No buyer has said enough yet to be placed.</Empty> : (
              <ul className="divide-y divide-line">{data.ranked.map((b) => <RankedRow key={b.id} buyer={b} />)}</ul>
            )}
          </Panel>
          {closed.length > 0 && (
            <Panel title="Closed in the last 7 days">
              <ul className="divide-y divide-line">{closed.map((h) => <HandoverRow key={h.id} handover={h} onChanged={reload} />)}</ul>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
