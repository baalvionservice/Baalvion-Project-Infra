'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Empty, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/text';
import type { Suppression } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const BASE = '/platform/suppressions';

function Add({ onAdded }: { onAdded: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [done, setDone] = useState('');

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setDone('');
    void run(async () => {
      const entry = await api<Suppression & { alreadyListed: boolean }>(BASE, {
        method: 'POST', body: { kind: form.get('kind'), value: String(form.get('value')).trim(), reason: String(form.get('reason')).trim() },
      });
      setDone(entry.alreadyListed ? `${entry.value} was already on the list.` : `${entry.value} is blocked for every business.`);
      element.reset();
      await onAdded();
    });
  }

  return (
    <Panel title="Block a number or email" note="It applies to every business at once">
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-[10rem_1fr_1fr]">
        <Field label="Kind"><select name="kind" className="control"><option value="phone">Phone</option><option value="email">Email</option></select></Field>
        <Field label="Number or email" hint="A number without a country code is read as Indian"><input name="value" required minLength={3} maxLength={254} className="control" /></Field>
        <Field label="Why"><input name="reason" required minLength={2} maxLength={300} className="control" /></Field>
        {error && <div className="sm:col-span-3"><Notice tone="error">{error}</Notice></div>}
        {done && <div className="sm:col-span-3"><Notice>{done}</Notice></div>}
        <div className="sm:col-span-3"><Button type="submit" tone="primary" busy={busy}>Block</Button></div>
      </form>
    </Panel>
  );
}

function Entry({ entry, onRemoved }: { entry: Suppression; onRemoved: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [removing, setRemoving] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason')).trim();
    void run(async () => {
      await api(`${BASE}/${entry.id}/remove`, { method: 'POST', body: { reason } });
      await onRemoved();
    });
  }

  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <span className="block font-medium text-ink">{entry.value}</span>
          <span className="block text-[12.5px] text-muted">
            {entry.removed_at ? `Allowed again ${formatDate(entry.removed_at)}: ${entry.removal_reason}` : `Blocked ${formatDate(entry.created_at)}: ${entry.reason}`}
          </span>
        </span>
        {!entry.removed_at && !removing && <Button onClick={() => setRemoving(true)}>Allow again</Button>}
      </div>
      {removing && !entry.removed_at && (
        <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1"><Field label="Why may they be contacted again?"><input name="reason" required minLength={2} maxLength={300} className="control" /></Field></div>
          <Button type="submit" tone="danger" busy={busy}>Confirm</Button>
          <Button onClick={() => setRemoving(false)}>Keep blocked</Button>
        </form>
      )}
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

export default function DoNotContact() {
  const { data, error, reload } = useLoad(useCallback(() => api<Suppression[]>(BASE), []));

  return (
    <>
      <PageHeader title="Do not contact" note="People nobody on the platform may call or message. Each business also keeps its own list." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-8">
          <Add onAdded={reload} />
          <Panel title="The list">
            {data.length === 0 ? <Empty>Nobody is blocked across the platform.</Empty> : (
              <ul className="divide-y divide-line">{data.map((e) => <Entry key={e.id} entry={e} onRemoved={reload} />)}</ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
