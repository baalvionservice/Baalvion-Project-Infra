'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { listAudit, listCreators, updateCreator, when, type AuditEvent, type Creator, type Me } from '@/lib/api';

export function Creators({ me }: { me: Me }) {
  const [rows, setRows] = useState<Creator[] | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [history, setHistory] = useState<AuditEvent[]>([]);
  const canManage = me.permissions.includes('creator.manage');
  const canSeeHistory = me.permissions.includes('audit.read');

  const load = useCallback(async () => {
    try {
      setRows(await listCreators());
      setError('');
    } catch {
      setError('Could not load creators.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setHistory([]);
    if (selectedId && canSeeHistory) listAudit({ type: 'creator', id: selectedId }).then(setHistory, () => setHistory([]));
  }, [selectedId, canSeeHistory, rows]);

  const query = search.trim().toLowerCase();
  const visible = (rows ?? []).filter(
    (c) => (!status || c.status === status) && (!query || [c.display_name, c.email, c.channel_url, c.niche].some((v) => v?.toLowerCase().includes(query))),
  );
  const selected = visible.find((c) => c.id === selectedId) ?? null;
  const statuses = [...new Set((rows ?? []).map((c) => c.status))];

  async function save(id: number, changes: Record<string, string>) {
    try {
      await updateCreator(id, changes);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    }
  }

  function onDetails(event: FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save(id, Object.fromEntries(['relationship', 'manager_user_id', 'user_id', 'note'].map((k) => [k, String(data.get(k) ?? '')])));
  }

  return (
    <>
      <div className="title">
        <h1>Creators</h1>
        <button onClick={load}>Refresh</button>
      </div>
      <div className="filters">
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">any status</option>
          {statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <input aria-label="Search" type="search" placeholder="Search name, email, channel, niche" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {rows?.length === 0 && <p className="muted">No creators yet. Approve a membership application, then create the record from it.</p>}

      <div className="split">
        <ul className="list">
          {visible.map((c) => (
            <li key={c.id}>
              <button aria-pressed={c.id === selectedId} onClick={() => setSelectedId(c.id)}>
                <b>{c.display_name}</b>
                <span className="tag">{c.status}</span>
                <small>{[c.relationship, c.niche, c.country].filter(Boolean).join(' · ')}</small>
              </button>
            </li>
          ))}
        </ul>

        {selected && (
          <section className="card detail" aria-label="Creator" key={`${selected.id}-${selected.status}`}>
            <h2>{selected.display_name}</h2>
            <dl>
              <dt>Email</dt>
              <dd><a href={`mailto:${selected.email}`}>{selected.email}</a></dd>
              <dt>Channel (not verified)</dt>
              <dd><a href={selected.channel_url} target="_blank" rel="noopener noreferrer">{selected.channel_url}</a></dd>
              <dt>About</dt>
              <dd className="message">{selected.bio || '—'}</dd>
              <dt>Agreed to be listed to brands</dt>
              <dd>{selected.listed_consent ? 'Yes' : 'No'}</dd>
              <dt>Status</dt>
              <dd>{selected.status}</dd>
            </dl>

            {canManage && (
              <>
                {selected.next_statuses.length > 0 && (
                  <div className="actions">
                    {selected.next_statuses.map((next) => (
                      <button key={next} onClick={() => save(selected.id, { status: next })}>Move to {next}</button>
                    ))}
                  </div>
                )}
                <form onSubmit={(e) => onDetails(e, selected.id)}>
                  <h3>Account and manager</h3>
                  <label>
                    Relationship
                    <select name="relationship" defaultValue={selected.relationship}>
                      <option value="independent">Independent (marketplace)</option>
                      <option value="managed">Managed by us</option>
                    </select>
                  </label>
                  <label>
                    Manager’s account ID
                    <input name="manager_user_id" defaultValue={selected.manager_user_id ?? ''} maxLength={64} />
                  </label>
                  <label>
                    Creator’s account ID (from their dashboard)
                    <input name="user_id" defaultValue={selected.user_id ?? ''} maxLength={64} />
                  </label>
                  <label>
                    Note for the record
                    <input name="note" maxLength={500} />
                  </label>
                  <button className="primary">Save</button>
                </form>
              </>
            )}

            {history.length > 0 && (
              <>
                <h3>History</h3>
                <ul className="history">
                  {history.map((e) => (
                    <li key={e.id}>
                      {Object.entries(e.after ?? {}).map(([k, v]) => `${k}: ${v ?? 'none'}`).join(', ') || e.action} · {e.actor_role} · {when(e)}
                      {e.note && <em>{e.note}</em>}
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
