'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { Button, Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { formatWhen } from '@/lib/text';
import type { CallMessage, MessageBox } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

function Row({ message, onChanged }: { message: CallMessage; onChanged: () => Promise<void> }) {
  const { workspace, base, path } = useWorkspace();
  const { busy, error, run } = useAction();
  const done = message.doneAt !== null;

  const mark = () => run(async () => {
    await api(`${base}/messages/${message.id}`, { method: 'POST', body: { done: !done } });
    await onChanged();
  });

  return (
    <li className={cx('px-5 py-4', message.urgent && !done && 'border-l-[3px] border-danger')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <p>
            {message.urgent && <strong className="mr-2 font-semibold text-danger">Urgent</strong>}
            <span className="name">{message.name || 'Name not given'}</span>
          </p>
          <p className="whitespace-pre-wrap break-words">{message.body}</p>
          <p className="mt-1 text-[12.5px] text-muted">
            {formatWhen(message.takenAt, workspace.timezone)}
            {message.phone && <> · <a href={`tel:${message.phone}`} className="underline underline-offset-2">{message.phone}</a></>}
            {' · '}<Link href={`${path}/records/${message.callId}`} className="underline underline-offset-2">The call</Link>
          </p>
        </div>
        <Button busy={busy} tone={done ? 'plain' : 'primary'} onClick={() => void mark()}>{done ? 'Open again' : 'Done'}</Button>
      </div>
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

export default function Messages() {
  const { base } = useWorkspace();
  const { data, error, reload } = useLoad(useCallback(() => api<MessageBox>(`${base}/messages`), [base]));

  return (
    <>
      <PageHeader title="Messages" note="What callers asked your assistant to pass on. Nobody is alerted by text or email yet, so look here often." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="max-w-4xl space-y-6">
          <Panel title="Waiting" note={data.open.length ? `${data.open.length} to deal with, urgent first` : undefined}>
            {data.open.length === 0 ? <Empty>Nothing is waiting.</Empty> : (
              <ul className="divide-y divide-line">{data.open.map((m) => <Row key={m.id} message={m} onChanged={reload} />)}</ul>
            )}
          </Panel>
          {data.done.length > 0 && (
            <Panel title="Recently done">
              <ul className="divide-y divide-line">{data.done.map((m) => <Row key={m.id} message={m} onChanged={reload} />)}</ul>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
