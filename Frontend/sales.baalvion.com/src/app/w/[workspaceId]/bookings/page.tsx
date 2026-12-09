'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { todayIn } from '@/components/book/time';
import { Loading } from '@/components/gate';
import { DealRow, RequestRow } from '@/components/property/rows';
import { Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { Deal, OpenRequest } from '@/lib/property';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const ENDED = ['completed', 'cancelled'];

export default function BookingsPage() {
  const { workspace, base, path } = useWorkspace();
  const load = useCallback(async () => {
    const [deals, requests] = await Promise.all([api<Deal[]>(`${base}/property/bookings`), api<OpenRequest[]>(`${base}/property/requests`)]);
    return { deals, requests };
  }, [base]);
  const { data, error, reload } = useLoad(load);
  const running = data?.deals.filter((d) => !ENDED.includes(d.status)) ?? [];
  const ended = data?.deals.filter((d) => ENDED.includes(d.status)) ?? [];

  return (
    <>
      <PageHeader title="Bookings" note="From the first hold to the keys, and what buyers need afterwards. Money is written down here, never collected." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          <Panel title="In progress">
            {running.length === 0 ? <Empty>No home is on hold or booked. To start, open a buyer under <Link href={`${path}/leads`} className="link">Leads</Link> and hold a home for them.</Empty> : (
              <ul className="divide-y divide-line">{running.map((d) => <DealRow key={d.id} deal={d} />)}</ul>
            )}
          </Panel>
          <Panel title="After the sale" note="Open requests from buyers">
            {data.requests.length === 0 ? <Empty>Nothing is open. Add a request from the buyer’s booking.</Empty> : (
              <ul className="divide-y divide-line">{data.requests.map((r) => <RequestRow key={r.id} request={r} onChanged={reload} today={todayIn(workspace.timezone)} />)}</ul>
            )}
          </Panel>
          {ended.length > 0 && (
            <Panel title="Completed and cancelled">
              <ul className="divide-y divide-line">{ended.map((d) => <DealRow key={d.id} deal={d} />)}</ul>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
