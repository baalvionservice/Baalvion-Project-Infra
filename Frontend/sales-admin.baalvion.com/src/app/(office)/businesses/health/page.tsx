'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback } from 'react';
import { HealthRow, missing, troubles } from '@/components/activity';
import { Loading } from '@/components/gate';
import { sectorGroups, sectorOf } from '@/components/sectors';
import { Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { Activity, BusinessActivity } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

// Trouble first, then those still being set up.
const rank = (b: BusinessActivity) => (b.waiting.urgent ? 0 : troubles(b).length ? 1 : missing(b).length ? 2 : 3);

function Businesses({ data }: { data: Activity }) {
  const chosen = useSearchParams().get('sector');
  const groups = sectorGroups(data);
  const shown = data.businesses.filter((b) => !chosen || sectorOf(b) === chosen);
  const choices = [
    { id: null, label: 'All sectors', total: data.businesses.length },
    ...groups.map((g) => ({ id: g.id, label: g.label, total: g.members.length })),
  ];

  return (
    <div className="space-y-5">
      <nav aria-label="Sectors" className="flex flex-wrap gap-x-6 gap-y-2 border-b border-line">
        {choices.map((c) => (
          <Link
            key={c.id ?? 'all'} href={c.id ? `/businesses/health?sector=${c.id}` : '/businesses/health'}
            aria-current={chosen === c.id ? 'page' : undefined}
            className={cx('-mb-px border-b-2 pb-2 text-[14px] font-medium', chosen === c.id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink')}
          >
            {c.label} <span className="text-muted">{c.total}</span>
          </Link>
        ))}
      </nav>
      <Panel title="Businesses">
        {shown.length === 0 ? <Empty>{chosen ? 'No business in this sector yet.' : 'No business has joined yet.'}</Empty> : (
          <ul className="divide-y divide-line">
            {[...shown].sort((a, b) => rank(a) - rank(b)).map((b) => <HealthRow key={b.id} business={b} />)}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export default function Health() {
  const { data, error } = useLoad(useCallback(() => api<Activity>('/platform/activity'), []));

  return (
    <>
      <PageHeader title="Set-up and activity" note="Who is ready, who needs help. You see counts only: never a caller’s name, number or message." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && <Suspense fallback={<Loading />}><Businesses data={data} /></Suspense>}
    </>
  );
}
