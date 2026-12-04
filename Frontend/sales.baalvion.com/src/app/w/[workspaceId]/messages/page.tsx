'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { MessageRow } from '@/components/messageRow';
import { Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { AlertSettings, MessageBox } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export default function Messages() {
  const { workspace, base, path } = useWorkspace();
  const { data, error, reload } = useLoad(useCallback(() => api<MessageBox>(`${base}/messages`), [base]));
  const { data: alerts } = useLoad(useCallback(() => api<AlertSettings>(`${base}/alerts`), [base]));
  const emailing = alerts !== null && alerts.sending && alerts.count > 0;

  return (
    <>
      <PageHeader
        title="Messages"
        note={(
          <>
            What callers asked your assistant to pass on.
            {alerts && (emailing ? ' Urgent ones are also emailed to your staff.' : ' No alerts are being sent, so look here often.')}
            {alerts && alerts.count === 0 && !alerts.isDemo && workspace.role === 'owner' && (
              <> <Link href={`${path}/settings`} className="underline underline-offset-2">Add an email for urgent ones</Link></>
            )}
          </>
        )}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="max-w-4xl space-y-6">
          <Panel title="Waiting" note={data.open.length ? `${data.open.length} to deal with, urgent first` : undefined}>
            {data.open.length === 0 ? <Empty>Nothing is waiting.</Empty> : (
              <ul className="divide-y divide-line">{data.open.map((m) => <MessageRow key={m.id} message={m} onChanged={reload} />)}</ul>
            )}
          </Panel>
          {data.done.length > 0 && (
            <Panel title="Recently done">
              <ul className="divide-y divide-line">{data.done.map((m) => <MessageRow key={m.id} message={m} onChanged={reload} />)}</ul>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
