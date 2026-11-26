'use client';

import { useEffect, useState } from 'react';
import { bulkBrands, fetchData, reviewBrand, reviewBrief, type Brand, type Brief, type Me } from '@/lib/api';
import { Pager, usePaged } from '@/lib/usePaged';
import { ExportButton } from './ExportButton';

function Filter({ value, onChange, options, search, onSearch }: { value: string; onChange: (v: string) => void; options: string[]; search: string; onSearch: (v: string) => void }) {
  return (
    <div className="filters">
      <select aria-label="Status" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">any status</option>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
      <input type="search" aria-label="Search" placeholder="Search" value={search} onChange={(e) => onSearch(e.target.value)} />
    </div>
  );
}

const ask = () => window.prompt('Note for the record (the brand sees notes on briefs)') ?? undefined;

export function Brands({ me }: { me: Me }) {
  const [status, setStatus] = useState('pending');
  const { rows, total, page, setPage, search, setSearch, error, run } = usePaged<Brand>(`brands?status=${status}`);
  const canManage = me.permissions.includes('brand.manage');
  const [ticked, setTicked] = useState<number[]>([]);
  useEffect(() => setTicked([]), [status, page]);

  async function decideTicked(next: string) {
    if (!window.confirm(`Mark ${ticked.length} brands as ${next}? Check each website first.`)) return;
    await run(() => bulkBrands(ticked, next));
    setTicked([]);
  }

  return (
    <>
      <div className="title"><h1>Brands</h1>{canManage && <ExportButton kind="brands" />}<button onClick={() => run()}>Refresh</button></div>
      <p className="muted">Check that the website belongs to the company and the email is on its domain before verifying.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <Filter value={status} onChange={setStatus} options={['pending', 'verified', 'rejected']} search={search} onSearch={setSearch} />
      {rows?.length === 0 && <p className="muted">No brands with this status.</p>}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {canManage && status === 'pending' && rows && rows.length > 0 && (
        <div className="bulk">
          <label className="check">
            <input type="checkbox" checked={ticked.length === rows.length} onChange={(e) => setTicked(e.target.checked ? rows.map((r) => r.id) : [])} />
            Select all on this page
          </label>
          <button className="primary" disabled={!ticked.length} onClick={() => decideTicked('verified')}>Verify selected</button>
          <button disabled={!ticked.length} onClick={() => decideTicked('rejected')}>Reject selected</button>
        </div>
      )}
      <ul className="planned">
        {rows?.map((b) => (
          <li key={b.id} className="card">
            {canManage && status === 'pending' && (
              <input type="checkbox" aria-label={`Select ${b.company_name}`} checked={ticked.includes(b.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, b.id] : ticked.filter((t) => t !== b.id))} />
            )}{' '}
            <b>{b.company_name}</b> <span className="tag">{b.status}</span>
            <p><a href={b.website} target="_blank" rel="noopener noreferrer">{b.website}</a></p>
            <p>{b.contact_name} · {b.email} {b.country}</p>
            {canManage && (
              <div className="actions">
                {b.status !== 'verified' && <button className="primary" onClick={() => run(() => reviewBrand(b.id, 'verified', ask()))}>Verify</button>}
                {b.status !== 'rejected' && <button onClick={() => run(() => reviewBrand(b.id, 'rejected', ask()))}>Reject</button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

// Opening a conversation is recorded in the audit log, so it loads only when asked for.
function Conversation({ id, status }: { id: number; status: string }) {
  const [lines, setLines] = useState<{ id: number; side: string; body: string }[] | null>(null);
  return (
    <div>
      <button onClick={() => fetchData<{ id: number; side: string; body: string }[]>(`invites/${id}/messages`).then(setLines, () => setLines([]))}>
        Read messages for invitation {id} ({status})
      </button>
      {lines?.length === 0 && <p className="muted">No messages.</p>}
      {lines?.map((m) => <p key={m.id} className="message"><b>{m.side}:</b> {m.body}</p>)}
    </div>
  );
}

export function Briefs({ me }: { me: Me }) {
  const [status, setStatus] = useState('submitted');
  const { rows, total, page, setPage, search, setSearch, error, run } = usePaged<Brief>(`briefs?status=${status}`);
  const canManage = me.permissions.includes('brief.manage');
  return (
    <>
      <div className="title"><h1>Campaign briefs</h1><button onClick={() => run()}>Refresh</button></div>
      {error && <p role="alert" className="error">{error}</p>}
      <Filter value={status} onChange={setStatus} options={['submitted', 'approved', 'rejected', 'closed']} search={search} onSearch={setSearch} />
      {rows?.length === 0 && <p className="muted">No briefs with this status.</p>}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      <ul className="planned">
        {rows?.map((b) => (
          <li key={b.id} className="card">
            <b>{b.title}</b> <span className="tag">{b.status}</span>
            <p>{b.company_name} · {b.currency} {b.budget} · by {b.deadline}</p>
            {canManage && b.invites?.map((invite) => <Conversation key={invite.id} id={invite.id} status={invite.status} />)}
            <details>
              <summary>Read the brief</summary>
              {([['Goals', b.goals], ['Deliverables', b.deliverables], ['Usage rights', b.usage_rights], ['Cancellation', b.cancellation_terms]] as const).map(([term, value]) => (
                <p key={term} className="message"><b>{term}:</b> {value}</p>
              ))}
            </details>
            {canManage && (
              <div className="actions">
                {b.status === 'submitted' && (
                  <>
                    <button className="primary" onClick={() => run(() => reviewBrief(b.id, 'approved', ask()))}>Approve</button>
                    <button onClick={() => run(() => reviewBrief(b.id, 'rejected', ask()))}>Reject</button>
                  </>
                )}
                {b.status === 'approved' && <button onClick={() => run(() => reviewBrief(b.id, 'closed', ask()))}>Close</button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
