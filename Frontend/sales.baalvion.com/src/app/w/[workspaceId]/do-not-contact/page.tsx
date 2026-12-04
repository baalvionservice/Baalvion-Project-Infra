'use client';

import { useCallback, useState } from 'react';
import { Complaints } from '@/components/complaints';
import { Loading } from '@/components/gate';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { formatWhen } from '@/lib/text';
import type { Suppression } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export default function DoNotContact() {
  const { workspace, base, canManage } = useWorkspace();
  const load = useCallback(() => api<Suppression[]>(`${base}/suppressions`), [base]);
  const { data, error, reload } = useLoad(load);
  const { busy, error: actionError, run } = useAction();
  const [removing, setRemoving] = useState<string | null>(null);

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void run(async () => {
      await api(`${base}/suppressions`, {
        method: 'POST',
        body: { kind: form.get('kind'), value: String(form.get('value')), reason: String(form.get('reason')) },
      });
      element.reset();
      await reload();
    });
  }

  function remove(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason'));
    void run(async () => {
      await api(`${base}/suppressions/${id}/remove`, { method: 'POST', body: { reason } });
      setRemoving(null);
      await reload();
    });
  }

  return (
    <>
      <PageHeader title="Do not contact" note="Numbers and addresses here are blocked on every channel for the matching lead." />
      <div className="space-y-6">
        <Panel title="Add to the list">
          <form onSubmit={add} className="grid items-end gap-3 p-4 sm:grid-cols-[9rem_1fr_1fr_auto]">
            <Field label="Type"><select name="kind" className="control"><option value="phone">Phone</option><option value="email">Email</option></select></Field>
            <Field label="Number or address"><input name="value" required minLength={3} maxLength={254} className="control" /></Field>
            <Field label="Reason"><input name="reason" required minLength={2} maxLength={300} className="control" /></Field>
            <Button type="submit" tone="primary" busy={busy}>Add</Button>
          </form>
        </Panel>
        {actionError && <Notice tone="error">{actionError}</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        {!data && !error && <Loading />}
        {data && data.length === 0 && <Notice>The list is empty.</Notice>}
        {data && data.length > 0 && (
          <div className="panel overflow-x-auto">
            <table className="sheet">
              <thead><tr><th>Blocked</th><th>Reason</th><th>Added</th><th>Status</th></tr></thead>
              <tbody>
                {data.map((entry) => (
                  <tr key={entry.id}>
                    <td className="break-all font-mono text-[13px]">{entry.value}</td>
                    <td>{entry.reason}</td>
                    <td className="whitespace-nowrap">{formatWhen(entry.created_at, workspace.timezone)}</td>
                    <td>
                      {entry.removed_at ? (
                        <span className="text-muted">Removed: {entry.removal_reason}</span>
                      ) : removing === entry.id ? (
                        <form onSubmit={(e) => remove(e, entry.id)} className="flex flex-wrap gap-2">
                          <input name="reason" required minLength={2} maxLength={300} aria-label="Why remove it" placeholder="Why remove it?" className="control w-52" />
                          <Button type="submit" tone="danger" busy={busy}>Remove</Button>
                          <Button onClick={() => setRemoving(null)}>Cancel</Button>
                        </form>
                      ) : canManage ? (
                        <Button onClick={() => setRemoving(entry.id)}>Remove…</Button>
                      ) : 'Blocked'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Complaints onChanged={reload} />
      </div>
    </>
  );
}
