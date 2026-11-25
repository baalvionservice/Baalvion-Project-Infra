'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { listOutbox, listTickets, readTicket, updateTicket, when, type Me, type Notice, type Ticket, type TicketMessage } from '@/lib/api';

export function Support({ me }: { me: Me }) {
  const [rows, setRows] = useState<Ticket[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [thread, setThread] = useState<TicketMessage[]>([]);
  const [error, setError] = useState('');
  const canManage = me.permissions.includes('ticket.manage');
  const selected = rows?.find((t) => t.id === selectedId) ?? null;

  const load = useCallback(async () => {
    try {
      setRows(await listTickets());
      setError('');
    } catch {
      setError('Could not load requests.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setThread([]);
    if (selectedId) readTicket(selectedId).then(setThread, () => setError('Could not load the conversation.'));
  }, [selectedId, rows]);

  async function change(id: number, changes: Record<string, unknown>) {
    try {
      await updateTicket(id, changes);
      await load();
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
      {rows?.length === 0 && <p className="muted">No requests.</p>}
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
  const [rows, setRows] = useState<Notice[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    listOutbox().then(setRows, () => setError('Could not load notices.'));
  }, []);

  return (
    <>
      <div className="title"><h1>Email notices</h1></div>
      <p className="muted">Recorded only. No email is sent.</p>
      {error && <p role="alert" className="error">{error}</p>}
      {rows?.length === 0 && <p className="muted">Nothing recorded.</p>}
      {rows && rows.length > 0 && (
        <div className="scroll">
          <table>
            <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Text</th></tr></thead>
            <tbody>
              {rows.map((n) => (
                <tr key={n.id}><td>{when(n)}</td><td>{n.to_email}</td><td>{n.subject}</td><td>{n.body}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
