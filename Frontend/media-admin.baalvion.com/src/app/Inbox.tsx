'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, createCreator, listAudit, listEnquiries, setStatus, when, type AuditEvent, type Enquiry, type Me, type Status } from '@/lib/api';

const TYPES = [
  ['', 'Everything'],
  ['membership', 'Membership applications'],
  ['service', 'Service interest'],
  ['contact', 'Messages'],
] as const;

const STATUSES = ['', 'new', 'approved', 'rejected'] as const;

export function Inbox({ me }: { me: Me }) {
  const [rows, setRows] = useState<Enquiry[] | null>(null);
  const [error, setError] = useState('');
  const [type, setType] = useState('');
  const [status, setStatusFilter] = useState<string>('new');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<AuditEvent[]>([]);
  const canSeeHistory = me.permissions.includes('audit.read');
  const [created, setCreated] = useState('');

  const load = useCallback(async () => {
    try {
      setRows(await listEnquiries());
      setError('');
    } catch (err) {
      const forbidden = err instanceof ApiError && err.status === 403;
      setError(forbidden ? 'Your account is not a super admin, so it cannot see applications.' : 'Could not load applications.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const query = search.trim().toLowerCase();
  const visible = (rows ?? []).filter(
    (row) =>
      (!type || row.type === type) &&
      (!status || row.status === status) &&
      (!query || [row.name, row.email, row.topic, row.message, row.channel_url].some((v) => v?.toLowerCase().includes(query))),
  );
  const selected = visible.find((row) => row.id === selectedId) ?? null;
  const canDecide = selected ? me.permissions.includes(`enquiry.${selected.type}.decide`) : false;

  useEffect(() => {
    setNote('');
    setCreated('');
    setHistory([]);
    if (selectedId && canSeeHistory) listAudit({ type: 'enquiry', id: selectedId }).then(setHistory, () => setHistory([]));
  }, [selectedId, canSeeHistory, rows]);

  async function addCreator(id: number) {
    try {
      await createCreator(id);
      setCreated('Creator record created. See Creators.');
    } catch (err) {
      setCreated(err instanceof Error ? err.message : 'Could not create the record');
    }
  }

  async function decide(id: number, next: Status) {
    setSaving(true);
    try {
      await setStatus(id, next, note);
      setNote('');
      await load();
    } catch {
      setError('Could not save that decision.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="title">
        <h1>Applications and messages</h1>
        <button onClick={load}>Refresh</button>
      </div>

        <div className="filters">
          <select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Status" value={status} onChange={(e) => setStatusFilter(e.target.value)}>
            {STATUSES.map((value) => <option key={value} value={value}>{value || 'any status'}</option>)}
          </select>
          <input aria-label="Search" type="search" placeholder="Search name, email, text" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {error && <p role="alert" className="error">{error}</p>}
        {!rows && !error && <p>Loading…</p>}
        {rows?.length === 200 && <p className="muted">Showing the latest 200 only.</p>}

        <div className="split">
          <ul className="list">
            {rows && visible.length === 0 && <li className="muted">Nothing matches.</li>}
            {visible.map((row) => (
              <li key={row.id}>
                <button aria-pressed={row.id === selectedId} onClick={() => setSelectedId(row.id)}>
                  <b>{row.name}</b>
                  <span className={`tag ${row.status}`}>{row.status}</span>
                  <small>{[row.type, row.topic, when(row)].filter(Boolean).join(' · ')}</small>
                </button>
              </li>
            ))}
          </ul>

          {selected && (
            <section className="card detail" aria-label="Details">
              <h2>{selected.name}</h2>
              <dl>
                <dt>Email</dt>
                <dd><a href={`mailto:${selected.email}`}>{selected.email}</a></dd>
                {selected.channel_url && (
                  <>
                    <dt>Channel</dt>
                    <dd><a href={selected.channel_url} target="_blank" rel="noopener noreferrer">{selected.channel_url}</a></dd>
                  </>
                )}
                {selected.audience_size != null && (
                  <>
                    <dt>Followers (self-reported)</dt>
                    <dd>{selected.audience_size.toLocaleString()}</dd>
                  </>
                )}
                {selected.topic && (
                  <>
                    <dt>Topic</dt>
                    <dd>{selected.topic}</dd>
                  </>
                )}
                <dt>Message</dt>
                <dd className="message">{selected.message || '—'}</dd>
              </dl>
              {canDecide ? (
                <>
                  <label className="note">
                    Note for the record (optional)
                    <textarea value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} />
                  </label>
                  <div className="actions">
                    <button className="primary" disabled={saving || selected.status === 'approved'} onClick={() => decide(selected.id, 'approved')}>Approve</button>
                    <button disabled={saving || selected.status === 'rejected'} onClick={() => decide(selected.id, 'rejected')}>Reject</button>
                    <button disabled={saving || selected.status === 'new'} onClick={() => decide(selected.id, 'new')}>Mark as new</button>
                  </div>
                  <p className="muted">A decision does not email the person. Reply to them yourself.</p>
                </>
              ) : (
                <p className="muted">Your role can view this but not decide it.</p>
              )}
              {selected.type === 'membership' && selected.status === 'approved' && me.permissions.includes('creator.manage') && (
                <div className="actions">
                  <button onClick={() => addCreator(selected.id)}>Create creator record</button>
                  {created && <span role="status" className="muted">{created}</span>}
                </div>
              )}
              {history.length > 0 && (
                <>
                  <h3>History</h3>
                  <ul className="history">
                    {history.map((event) => (
                      <li key={event.id}>
                        {String(event.after?.status ?? event.action)} · {event.actor_role} (account {event.actor_id}) · {when(event)}
                        {event.note && <em>{event.note}</em>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>
    </>
  );
}
