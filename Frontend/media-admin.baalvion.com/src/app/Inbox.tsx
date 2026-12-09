'use client';

import { useEffect, useState } from 'react';
import { createCreator, listAudit, rejectEnquiries, setStatus, when, type AuditEvent, type Enquiry, type Me, type Status } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { Pager, usePaged } from '@/lib/usePaged';
import { ExportButton } from './ExportButton';
import { query, SavedViews, SortSelect } from './ListTools';
import { confirmAction, toast } from './ui/feedback';
import { Alert, Avatar, Badge, Empty, Loading, PageHeader, RefreshButton, SearchField, Segmented } from './ui/kit';

const TYPES = [
  ['', 'Every type'],
  ['membership', 'Membership applications'],
  ['service', 'Service interest'],
  ['contact', 'Messages'],
] as const;

const STATUSES = ['new', 'approved', 'rejected'] as const;

export function Inbox({ me, focus }: { me: Me; focus?: Focus }) {
  const [type, setType] = useState('');
  const [status, setStatusFilter] = useState<string>(focus ? '' : 'new');
  const [sort, setSort] = useState('');
  const { rows, total, page, setPage, search, setSearch, error, setError, run } = usePaged<Enquiry>(
    `/brand-bff/enquiries?${query({ type, status, sort })}`,
    focus?.q,
  );
  const [ticked, setTicked] = useState<number[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(focus?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState('');
  const [invite, setInvite] = useState(true);
  const [history, setHistory] = useState<AuditEvent[]>([]);
  const canSeeHistory = me.permissions.includes('audit.read');

  const visible = rows ?? [];
  const selected = visible.find((row) => row.id === selectedId) ?? null;
  const canDecide = selected ? me.permissions.includes(`enquiry.${selected.type}.decide`) : false;
  // Bulk rejection is offered for new applications this role may decide.
  const decidable = status === 'new' ? visible.filter((row) => me.permissions.includes(`enquiry.${row.type}.decide`)) : [];
  useEffect(() => setTicked([]), [type, status, page, sort, search]);

  async function rejectTicked() {
    if (!(await confirmAction(`Reject ${ticked.length} applications? Nobody is emailed.`, 'Reject'))) return;
    await run(async () => {
      const result = await rejectEnquiries(ticked);
      toast(`${result.changed} rejected${result.skipped ? `, ${result.skipped} skipped` : ''}`);
    });
    setTicked([]);
  }

  useEffect(() => {
    setNote('');
    setInvite(true);
    setHistory([]);
    if (selectedId && canSeeHistory) listAudit({ type: 'enquiry', id: selectedId }).then(setHistory, () => setHistory([]));
  }, [selectedId, canSeeHistory, rows]);

  async function addCreator(id: number) {
    try {
      await createCreator(id);
      toast('Creator record created. See Creators.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the record');
    }
  }

  async function decide(id: number, next: Status) {
    setSaving(true);
    try {
      const result = await setStatus(id, next, note, invite);
      setNote('');
      const done = [result.creator_added && 'Creator record added.', result.invited && 'Invitation added to Email notices.'].filter(Boolean);
      toast(done.length ? `Approved. ${done.join(' ')}` : `Marked as ${next}`);
      await run();
    } catch {
      setError('Could not save that decision.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Applications and messages" description="Everything sent through the public forms.">
        {me.permissions.includes('enquiry.membership.decide') && (
          <ExportButton kind="applications" filters={query({ status, q: search.trim() })} label="Download membership applications" />
        )}
        <RefreshButton onClick={() => run()} />
      </PageHeader>
      <Segmented value={status} options={STATUSES} onChange={setStatusFilter} />
      <div className="toolbar">
        <select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
        <SearchField value={search} onChange={setSearch} placeholder="Search name, email, text" />
        <SortSelect sort={sort} setSort={setSort} options={[['name', 'Name, A to Z'], ['-name', 'Name, Z to A'], ['-audience_size', 'Most followers'], ['audience_size', 'Fewest followers']]} />
        <SavedViews screen="inbox" userId={String(me.user_id)} current={{ type, status, sort, search }} apply={(v) => { setType(v.type ?? ''); setStatusFilter(v.status ?? ''); setSort(v.sort ?? ''); setSearch(v.search ?? ''); }} />
      </div>

      {decidable.length > 0 && (
        <div className="bulk">
          <label className="check">
            <input type="checkbox" checked={ticked.length === decidable.length} onChange={(e) => setTicked(e.target.checked ? decidable.map((r) => r.id) : [])} />
            Select all on this page
          </label>
          <button className="danger" disabled={ticked.length === 0} onClick={rejectTicked}>{ticked.length ? `Reject ${ticked.length}` : 'Tick applications to reject'}</button>
        </div>
      )}

      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {rows && visible.length === 0 && <Empty title="Nothing matches">Try another status or search.</Empty>}

      {visible.length > 0 && (
        <div className="split">
          <ul className="list">
            {visible.map((row) => (
              <li key={row.id}>
                {decidable.some((d) => d.id === row.id) && (
                  <input type="checkbox" aria-label={`Select ${row.name}`} checked={ticked.includes(row.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, row.id] : ticked.filter((t) => t !== row.id))} />
                )}
                <button aria-pressed={row.id === selectedId} onClick={() => setSelectedId(row.id)}>
                  <Avatar name={row.name} />
                  <span className="who">
                    <b>{row.name}</b>
                    <small>{[row.type, row.topic, when(row)].filter(Boolean).join(' · ')}</small>
                  </span>
                  <Badge value={row.status} />
                </button>
              </li>
            ))}
          </ul>

          {selected ? (
            <section className="card detail" aria-label="Details">
              <div className="detailhead">
                <Avatar name={selected.name} />
                <div>
                  <h2>{selected.name}</h2>
                  <a href={`mailto:${selected.email}`}>{selected.email}</a>
                </div>
                <Badge value={selected.status} />
              </div>
              <dl>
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
                  <h3>Decision</h3>
                  <label>
                    Note for the record (optional)
                    <textarea value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} />
                  </label>
                  {selected.type === 'membership' && selected.status !== 'approved' && (
                    <label className="check">
                      <input type="checkbox" checked={invite} onChange={(e) => setInvite(e.target.checked)} />
                      On approval, email them how to create their account
                    </label>
                  )}
                  <div className="actions">
                    <button className="primary" disabled={saving || selected.status === 'approved'} onClick={() => decide(selected.id, 'approved')}>Approve</button>
                    <button className="danger" disabled={saving || selected.status === 'rejected'} onClick={() => decide(selected.id, 'rejected')}>Reject</button>
                    <button disabled={saving || selected.status === 'new'} onClick={() => decide(selected.id, 'new')}>Mark as new</button>
                  </div>
                  <p className="muted">Only the invitation above is emailed. For a rejection or a question, reply to them yourself.</p>
                </>
              ) : (
                <p className="muted">Your role can view this but not decide it.</p>
              )}
              {selected.type === 'membership' && selected.status === 'approved' && me.permissions.includes('creator.manage') && (
                <div className="actions spaced">
                  <button onClick={() => addCreator(selected.id)}>Create creator record if missing</button>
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
          ) : (
            <section className="card placeholder">
              <Empty title="Select an application">Its details and decision buttons appear here.</Empty>
            </section>
          )}
        </div>
      )}
    </>
  );
}
