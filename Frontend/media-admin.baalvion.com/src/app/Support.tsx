'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { readTicket, updateTicket, when, type Me, type Notice, type Ticket, type TicketMessage } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { Pager, usePaged } from '@/lib/usePaged';
import { toast } from './ui/feedback';
import { Alert, Badge, Empty, Loading, PageHeader, RefreshButton, SearchField, Segmented } from './ui/kit';

export function Support({ me, focus }: { me: Me; focus?: Focus }) {
  const [status, setStatus] = useState(focus ? '' : 'open');
  const { rows, total, page, setPage, search, setSearch, error, setError, run } = usePaged<Ticket>(`tickets?status=${status}`, focus?.q);
  const [selectedId, setSelectedId] = useState<number | null>(focus?.id ?? null);
  const [thread, setThread] = useState<TicketMessage[]>([]);
  const canManage = me.permissions.includes('ticket.manage');
  const selected = rows?.find((t) => t.id === selectedId) ?? null;

  useEffect(() => {
    setThread([]);
    if (selectedId) readTicket(selectedId).then(setThread, () => setError('Could not load the conversation.'));
  }, [selectedId, rows]);

  async function change(id: number, changes: Record<string, unknown>, done: string) {
    try {
      await updateTicket(id, changes);
      toast(done);
      await run();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
      return false;
    }
  }

  async function onReply(event: FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const internal = data.get('internal') === 'on';
    if (await change(id, { reply: String(data.get('reply')), internal }, internal ? 'Note added' : 'Reply added')) form.reset();
  }

  return (
    <>
      <PageHeader title="Support desk" description="Answer requests from creators and brands.">
        <RefreshButton onClick={() => run()} />
      </PageHeader>
      <Segmented value={status} options={['open', 'waiting', 'resolved']} onChange={setStatus} />
      <div className="toolbar">
        <SearchField value={search} onChange={setSearch} placeholder="Search subject or email" />
      </div>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="support" title="No requests here">Try another status or search.</Empty>}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {rows && rows.length > 0 && (
        <div className="split">
          <ul className="list">
            {rows.map((t) => (
              <li key={t.id}>
                <button aria-pressed={t.id === selectedId} onClick={() => setSelectedId(t.id)}>
                  <span className="who">
                    <b>#{t.id} {t.subject}</b>
                    <small>{t.category} · {t.priority} priority · {t.assignee_id ? `account ${t.assignee_id}` : 'unassigned'}</small>
                  </span>
                  <Badge value={t.overdue ? 'overdue' : t.status} />
                </button>
              </li>
            ))}
          </ul>
          {selected ? (
            <section className="card detail" aria-label="Request">
              <div className="detailhead">
                <div>
                  <h2>{selected.subject}</h2>
                  <span className="muted">{selected.email}</span>
                </div>
                <Badge value={selected.overdue ? 'overdue' : selected.status} />
              </div>
              {canManage && (
                <div className="actions spaced">
                  <button onClick={() => change(selected.id, { assign_to_me: true }, 'Assigned to you')}>Assign to me</button>
                  <button onClick={() => change(selected.id, { status: selected.status === 'resolved' ? 'open' : 'resolved' }, selected.status === 'resolved' ? 'Reopened' : 'Resolved')}>
                    {selected.status === 'resolved' ? 'Reopen' : 'Resolve'}
                  </button>
                </div>
              )}
              <div className="thread">
                {thread.map((m) => (
                  <div key={m.id} className={`bubble message${m.from_staff ? (m.internal ? ' private' : ' mine') : ''}`}>
                    <b>{m.from_staff ? (m.internal ? 'Internal note' : 'Staff') : 'Requester'}</b>
                    {m.body}
                  </div>
                ))}
              </div>
              {canManage && (
                <form onSubmit={(e) => onReply(e, selected.id)}>
                  <label>Reply<textarea name="reply" required minLength={2} maxLength={4000} rows={3} /></label>
                  <label className="check"><input type="checkbox" name="internal" /> Internal note (the requester cannot see it)</label>
                  <button className="primary">Add</button>
                </form>
              )}
            </section>
          ) : (
            <section className="card placeholder">
              <Empty icon="support" title="Select a request">The conversation appears here.</Empty>
            </section>
          )}
        </div>
      )}
    </>
  );
}

export function Outbox() {
  const { rows, total, page, setPage, error } = usePaged<Notice>('outbox');

  return (
    <>
      <PageHeader title="Email notices" description="Status “recorded” means nothing was sent. Sending is switched on in the server settings." />
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {rows?.length === 0 && <Empty icon="mail" title="Nothing recorded" />}
      {rows && rows.length > 0 && (
        <div className="tablecard">
          <table>
            <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Text</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((n) => (
                <tr key={n.id}><td>{when(n)}</td><td>{n.to_email}</td><td>{n.subject}</td><td className="message">{n.body}</td><td><Badge value={n.status} /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
