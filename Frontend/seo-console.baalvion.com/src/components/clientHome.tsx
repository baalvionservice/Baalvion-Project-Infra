'use client';

import { useCallback } from 'react';
import { Ring } from './charts';
import { Loading } from './gate';
import { Empty, Notice, PageHeader } from './ui';
import { api } from '@/lib/api';
import { BASE_PATH } from '@/lib/session';
import { date } from '@/lib/text';
import type { ClientSite } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

/** What a client sees after signing in: their websites, each opening its report. */
export function ClientHome() {
  const { data, error } = useLoad(useCallback(() => api<ClientSite[]>('/client/sites'), []));
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  return (
    <>
      <PageHeader title="Your websites" note="Reports prepared for you." />
      {data.length === 0 ? <div className="panel"><Empty>No websites have been shared with you yet.</Empty></div> : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {data.map((s) => (
            <li key={s.id} className="panel flex items-center gap-5 p-5">
              <Ring score={s.score} size={84} />
              <div className="min-w-0"><p className="name">{s.name}</p><p className="break-all text-muted">{s.url}</p>
                <p className="text-[12.5px] text-muted">{s.auditedAt ? `Checked ${date(s.auditedAt)}` : 'Not checked yet'}</p>
                {s.auditedAt && <p className="mt-1"><a className="link" href={`${BASE_PATH}/report-client/${s.id}`}>Open the report</a></p>}</div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
