'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { NeedsYou } from '@/components/report/attention';
import { Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { PIPELINE, STAGE_LABEL, toClock } from '@/lib/text';
import type { Attention, Summary } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

function Figure({ value, label, href }: { value: number; label: string; href: string }) {
  return (
    <Link href={href} className="panel block px-4 py-4 hover:border-ink">
      <span className="block font-mono text-[34px] leading-none text-ink">{value}</span>
      <span className="mt-2 block text-muted">{label}</span>
    </Link>
  );
}

export default function Today() {
  const { workspace, base, path, canManage } = useWorkspace();
  const load = useCallback(() => api<Summary>(`${base}/summary`), [base]);
  const { data, error } = useLoad(load);
  const attention = useLoad(useCallback(() => api<Attention>(`${base}/attention`), [base]));
  const total = data ? Object.values(data.stages).reduce((sum, n) => sum + (n ?? 0), 0) : 0;

  return (
    <>
      <PageHeader
        title="Today"
        note={`Calling hours ${toClock(workspace.contactStartMinute)} to ${toClock(workspace.contactEndMinute)}, ${workspace.timezone}`}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {attention.data && <div className="mb-6 empty:hidden"><NeedsYou attention={attention.data} /></div>}
      {!data && !error && <Loading />}
      {data && total === 0 && (
        <Notice>
          No leads yet. {canManage ? <Link href={`${path}/import`} className="link">Import your first file</Link> : 'Ask a manager to import them.'}
        </Notice>
      )}
      {data && total > 0 && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Figure value={data.queue.due} label="Due to be contacted now" href={`${path}/calls`} />
            <Figure value={data.queue.inProgress} label="Being contacted" href={`${path}/calls`} />
            <Figure value={data.queue.later} label="Waiting for a later time" href={`${path}/calls`} />
          </div>
          {data.duplicatesToReview > 0 && (
            <Notice tone="warn">
              <Link href={`${path}/leads?review=pending`} className="underline underline-offset-4">
                {data.duplicatesToReview} possible {data.duplicatesToReview === 1 ? 'duplicate needs' : 'duplicates need'} a decision
              </Link>
            </Notice>
          )}
          <Panel title={`Pipeline · ${total} ${total === 1 ? 'lead' : 'leads'}`}>
            <ul>
              {PIPELINE.map((stage) => {
                const count = data.stages[stage] ?? 0;
                return (
                  <li key={stage} className="border-b border-line last:border-b-0">
                    <Link href={`${path}/leads?stage=${stage}`} className="grid grid-cols-[minmax(0,12rem)_1fr_3rem] items-center gap-4 px-4 py-2.5 hover:bg-ground">
                      <span className="truncate">{STAGE_LABEL[stage]}</span>
                      <span aria-hidden className="h-2 bg-ground">
                        <span className="block h-2 bg-accent" style={{ width: `${(count / total) * 100}%` }} />
                      </span>
                      <span className="text-right font-mono text-ink">{count}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      )}
    </>
  );
}
