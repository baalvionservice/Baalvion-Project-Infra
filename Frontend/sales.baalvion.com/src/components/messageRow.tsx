'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { Button, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { formatWhen } from '@/lib/text';
import type { CallMessage } from '@/lib/types';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const ALERTS = { waiting: 'Email alert on its way', sent: 'Emailed to staff', failed: 'Email alert could not be sent' };

export function MessageRow({ message, onChanged }: { message: CallMessage; onChanged: () => Promise<void> }) {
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
            {message.alert && <> · <span className={cx(message.alert === 'failed' && 'font-medium text-danger')}>{ALERTS[message.alert]}</span></>}
          </p>
        </div>
        <Button busy={busy} tone={done ? 'plain' : 'primary'} onClick={() => void mark()}>{done ? 'Open again' : 'Done'}</Button>
      </div>
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}
