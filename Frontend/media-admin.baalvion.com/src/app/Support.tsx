'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { readTicket, updateTicket, when, type Me, type Notice, type Ticket, type TicketMessage } from '@/lib/api';
import { Pager, usePaged } from '@/lib/usePaged';

export function Support({ me }: { me: Me }) {
  const [status, setStatus] = useState('open');
  const { rows, total, page, setPage, search, setSearch, error, setError, run } = usePaged<Ticket>(`tickets?status=${status}`);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [thread, setThread] = useState<TicketMessage[]>([]);
  const canManage = me.permissions.includes('ticket.manage');
  const selected = rows?.find((t) => t.id === selectedId) ?? null;

  const load = () => run();

  useEffect(() => {
    setThread([]);
    if (selectedId) readTicket(selectedId).then(setThread, () => setError('Could not load the conversation.'));
  }, [selectedId, rows]);

  async function change(id: number, changes: Record<string, unknown>) {
    try {
      await updateTicket(id, changes);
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
    if (await change(id, { reply: String(data.get('reply')), internal: data.get('internal') === 'on' })) form.reset();
  }

  return (
    <>
      <div className="title"><h1>Support desk</h1><button onClick={load}>Refresh</button></div>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="filters">
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">any status</option>
          {['open', 'waiting', 'resolved'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <input type="search" aria-label="Search" placeholder="Search subject or email" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {rows?.length === 0 && <p className="muted">No requests.</p>}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      <div className="split">
        <ul className="list">
          {rows?.map((t) => (
            <li key={t.id}>
              <button aria-pressed={t.id === selectedId} onClick={() => setSelectedId(t.id)}>
                <b>#{t.id} {t.subject}</b>
                <span className={`tag ${t.overdue ? 'rejected' : ''}`}>{t.overdue ? 'overdue' : t.status}</span>
                <small>{t.category} · {t.priority} priority · {t.assignee_id ? `account ${t.assignee_id}` : 'unassigned'}</small>
              </button>
            </li>
          ))}
        </ul>
        {selected && (
          <section className="card detail" aria-label="Request">
            <h2>{selected.subject}</h2>
            <p className="muted">{selected.email}</p>
            {thread.map((m) => (
              <p key={m.id} className="message">
                <b>{m.from_staff ? (m.internal ? 'Internal note' : 'Staff') : 'Requester'}:</b> {m.body}
              </p>
            ))}
            {canManage && (
              <>
                <form onSubmit={(e) => onReply(e, selected.id)}>
                  <label className="note">Reply<textarea name="reply" required minLength={2} maxLength={4000} rows={3} /></label>
                  <label className="check"><input type="checkbox" name="internal" /> Internal note (the requester cannot see it)</label>
                  <button className="primary">Add</button>
                </form>
                <div className="actions">
                  <button onClick={() => change(selected.id, { assign_to_me: true })}>Assign to me</button>
                  <button onClick={() => change(selected.id, { status: selected.status === 'resolved' ? 'open' : 'resolved' })}>
                    {selected.status === 'resolved' ? 'Reopen' : 'Resolve'}
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </>
  );
}

export function Outbox() {
  const { rows, total, page, setPage, error } = usePaged<Notice>('outbox');

  return (
    <>
      <div className="title"><h1>Email notices</h1></div>
      <p className="muted">Status “recorded” means nothing was sent. Sending is switched on in the server settings.</p>
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {error && <p role="alert" className="error">{error}</p>}
      {rows?.length === 0 && <p className="muted">Nothing recorded.</p>}
      {rows && rows.length > 0 && (
        <div className="scroll">
          <table>
            <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Text</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((n) => (
                <tr key={n.id}><td>{when(n)}</td><td>{n.to_email}</td><td>{n.subject}</td><td>{n.body}</td><td>{n.status}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
