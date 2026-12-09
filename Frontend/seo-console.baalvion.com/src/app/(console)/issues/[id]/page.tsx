'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback } from 'react';
import { Tag } from '@/components/badges';
import { Loading } from '@/components/gate';
import { useMe } from '@/components/me';
import { Button, Empty, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { checkName, date } from '@/lib/text';
import type { IssueDetail, Team } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const KIND = { comment: 'commented', status: 'changed status', assigned: 'assigned to' };

export default function IssuePage() {
  const { id } = useParams<{ id: string }>();
  const { canWork } = useMe();
  const issue = useLoad(useCallback(() => api<IssueDetail>(`/issues/${id}`), [id]));
  const team = useLoad(useCallback(() => api<Team>('/team'), []));
  const { busy, error, run } = useAction();
  const change = (body: object) => run(async () => { await api(`/issues/${id}`, { method: 'PATCH', body }); await issue.reload(); });

  if (issue.error) return <Notice tone="error">{issue.error}</Notice>;
  if (!issue.data) return <Loading />;
  const i = issue.data;

  return (
    <>
      <PageHeader title={checkName(i.checkId)} note={<Link className="link" href={`/sites/${i.siteId}`}>{i.siteName}</Link>} actions={<Tag severity={i.severity} />} />
      <div className="space-y-6">
        {error && <Notice tone="error">{error}</Notice>}
        <Panel title="What was found">
          <div className="space-y-3 p-5">
            <p>{i.message}</p>
            <p className="break-all"><a className="link" href={i.url} target="_blank" rel="noreferrer">{i.url}</a></p>
            {i.evidence && <p className="break-words rounded-md bg-sand px-3 py-2 font-mono text-[12.5px]">{i.evidence}</p>}
            <p className="text-[12.5px] text-muted">First seen {date(i.firstSeenAt)} · last seen {date(i.lastSeenAt)} · {i.status}</p>
          </div>
        </Panel>
        {canWork && (
          <Panel title="Work on it">
            <div className="flex flex-wrap items-end gap-4 p-5">
              <Field label="Status">
                <select className="control" value={i.status} disabled={busy} onChange={(e) => void change({ status: e.target.value })}>
                  <option value="open">Open</option><option value="fixed">Fixed</option><option value="ignored">Ignored</option>
                </select>
              </Field>
              <Field label="Assigned to">
                <select className="control" value={i.assigneeId ?? ''} disabled={busy} onChange={(e) => void change({ assigneeId: e.target.value || null })}>
                  <option value="">Nobody</option>
                  {team.data?.members.filter((m) => m.active).map((m) => <option key={m.userId} value={m.userId}>{m.email}</option>)}
                </select>
              </Field>
              <p className="max-w-sm text-[12.5px] text-muted">A later audit reopens an issue marked fixed if it finds it again. Ignored issues stay ignored.</p>
            </div>
            <form className="space-y-3 border-t border-line p-5" onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              void change({ comment: String(new FormData(form).get('comment')) }).then((ok) => { if (ok) form.reset(); });
            }}>
              <Field label="Comment"><textarea name="comment" required maxLength={4000} rows={3} className="control py-2" /></Field>
              <Button type="submit" tone="primary" busy={busy}>Add comment</Button>
            </form>
          </Panel>
        )}
        <Panel title="History">
          {i.events.length === 0 ? <Empty>Nothing yet.</Empty> : (
            <ul className="divide-y divide-line">
              {i.events.map((e) => (
                <li key={e.id} className="px-5 py-3">
                  <p className="text-[12.5px] text-muted">{e.actorEmail ?? e.actor} {KIND[e.kind]} · {date(e.createdAt)}</p>
                  <p className="whitespace-pre-wrap break-words">{e.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
