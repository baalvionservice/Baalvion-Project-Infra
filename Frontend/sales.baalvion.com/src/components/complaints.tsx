'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { formatWhen } from '@/lib/text';
import type { Complaint } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export function Complaints({ onChanged }: { onChanged: () => Promise<void> }) {
  const { workspace, base, path, canManage } = useWorkspace();
  const load = useCallback(() => api<Complaint[]>(`${base}/complaints`), [base]);
  const { data, error, reload } = useLoad(load);
  const { busy, error: actionError, run } = useAction();
  const [answering, setAnswering] = useState<string | null>(null);

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void run(async () => {
      await api(`${base}/complaints`, { method: 'POST', body: { phone: String(form.get('phone')), description: String(form.get('description')) } });
      element.reset();
      await Promise.all([reload(), onChanged()]);
    });
  }

  function resolve(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const resolution = String(new FormData(event.currentTarget).get('resolution'));
    void run(async () => {
      await api(`${base}/complaints/${id}/resolve`, { method: 'POST', body: { resolution } });
      setAnswering(null);
      await reload();
    });
  }

  return (
    <Panel title="Complaints">
      <form onSubmit={add} className="grid items-end gap-3 p-4 sm:grid-cols-[12rem_1fr_auto]">
        <Field label="Their phone number"><input name="phone" required minLength={3} maxLength={30} className="control" /></Field>
        <Field label="What happened"><input name="description" required minLength={5} maxLength={2000} className="control" /></Field>
        <Button type="submit" busy={busy}>Record and stop contact</Button>
      </form>
      {(error || actionError) && <div className="px-4 pb-4"><Notice tone="error">{error ?? actionError}</Notice></div>}
      {data && data.length > 0 && (
        <ul className="border-t border-line">
          {data.map((c) => (
            <li key={c.id} className="border-b border-line p-4 last:border-b-0">
              <p className="flex flex-wrap gap-x-4 text-[13px] text-muted">
                <span className="font-mono">{c.phone}</span>
                <span>{formatWhen(c.receivedAt, workspace.timezone)}</span>
                <span className={c.status === 'open' ? 'font-medium text-warn' : undefined}>{c.status === 'open' ? 'Open' : 'Resolved'}</span>
                {c.leadId && <Link href={`${path}/leads/${c.leadId}`} className="link">Open the lead</Link>}
              </p>
              <p className="mt-1 break-words text-ink">{c.description}</p>
              {c.resolution && <p className="mt-1 text-muted">Answer: {c.resolution}</p>}
              {c.status === 'open' && canManage && (answering === c.id ? (
                <form onSubmit={(e) => resolve(e, c.id)} className="mt-2 flex flex-wrap gap-2">
                  <input name="resolution" required minLength={5} maxLength={2000} aria-label="What was done" placeholder="What was done?" className="control w-80 max-w-full" />
                  <Button type="submit" tone="primary" busy={busy}>Close complaint</Button>
                  <Button onClick={() => setAnswering(null)}>Cancel</Button>
                </form>
              ) : <Button className="mt-2" onClick={() => setAnswering(c.id)}>Resolve…</Button>)}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
