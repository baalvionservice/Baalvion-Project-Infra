'use client';

import { useEffect, useState } from 'react';
import { bulkBrands, fetchData, reviewBrand, reviewBrief, type Brand, type Brief, type Me } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { Pager, usePaged } from '@/lib/usePaged';
import { ExportButton } from './ExportButton';
import { askText, confirmAction, toast } from './ui/feedback';
import { Alert, Avatar, Badge, Empty, Loading, PageHeader, RefreshButton, SearchField, Segmented } from './ui/kit';

const askNote = (title: string, confirm: string) => askText(title, 'Note for the record (optional; the brand sees notes on briefs)', { confirm });

export function Brands({ me, focus }: { me: Me; focus?: Focus }) {
  const [status, setStatus] = useState(focus ? '' : 'pending');
  const { rows, total, page, setPage, search, setSearch, error, run } = usePaged<Brand>(`brands?status=${status}`, focus?.q);
  const canManage = me.permissions.includes('brand.manage');
  const [ticked, setTicked] = useState<number[]>([]);
  useEffect(() => setTicked([]), [status, page]);
  const bulk = canManage && status === 'pending';

  async function decide(brand: Brand, next: 'verified' | 'rejected') {
    const note = await askNote(`Mark ${brand.company_name} as ${next}?`, next === 'verified' ? 'Verify' : 'Reject');
    if (note === null) return;
    if (await run(() => reviewBrand(brand.id, next, note || undefined))) toast(`${brand.company_name} marked as ${next}`);
  }

  async function decideTicked(next: string) {
    if (!(await confirmAction(`Mark ${ticked.length} brands as ${next}? Check each website first.`))) return;
    if (await run(() => bulkBrands(ticked, next))) toast(`${ticked.length} brands marked as ${next}`);
    setTicked([]);
  }

  return (
    <>
      <PageHeader title="Brands" description="Check that the website belongs to the company and the email is on its domain before verifying.">
        {canManage && <ExportButton kind="brands" />}
        <RefreshButton onClick={() => run()} />
      </PageHeader>
      <Segmented value={status} options={['pending', 'verified', 'rejected']} onChange={setStatus} />
      <div className="toolbar">
        <SearchField value={search} onChange={setSearch} placeholder="Search brands" />
      </div>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="building" title="No brands here">Try another status or search.</Empty>}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {bulk && rows && rows.length > 0 && (
        <div className="bulk">
          <label className="check">
            <input type="checkbox" checked={ticked.length === rows.length} onChange={(e) => setTicked(e.target.checked ? rows.map((r) => r.id) : [])} />
            Select all on this page
          </label>
          <button className="primary" disabled={!ticked.length} onClick={() => decideTicked('verified')}>Verify selected</button>
          <button className="danger" disabled={!ticked.length} onClick={() => decideTicked('rejected')}>Reject selected</button>
        </div>
      )}
      <ul className="cards">
        {rows?.map((b) => (
          <li key={b.id} className="card">
            <div className="detailhead">
              {bulk && <input type="checkbox" aria-label={`Select ${b.company_name}`} checked={ticked.includes(b.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, b.id] : ticked.filter((t) => t !== b.id))} />}
              <Avatar name={b.company_name} />
              <div><h2>{b.company_name}</h2></div>
              <Badge value={b.status} />
            </div>
            <p><a href={b.website} target="_blank" rel="noopener noreferrer">{b.website}</a></p>
            <p className="muted">{[b.contact_name, b.email, b.country].filter(Boolean).join(' · ')}</p>
            {canManage && (
              <div className="actions">
                {b.status !== 'verified' && <button className="primary" onClick={() => decide(b, 'verified')}>Verify</button>}
                {b.status !== 'rejected' && <button className="danger" onClick={() => decide(b, 'rejected')}>Reject</button>}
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
      <button className="link" onClick={() => fetchData<{ id: number; side: string; body: string }[]>(`invites/${id}/messages`).then(setLines, () => setLines([]))}>
        Read messages for invitation {id} ({status})
      </button>
      {lines?.length === 0 && <p className="muted">No messages.</p>}
      {lines && lines.length > 0 && (
        <div className="thread">
          {lines.map((m) => (
            <div key={m.id} className="bubble message"><b>{m.side}</b>{m.body}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Briefs({ me, focus }: { me: Me; focus?: Focus }) {
  const [status, setStatus] = useState(focus ? '' : 'submitted');
  const { rows, total, page, setPage, search, setSearch, error, run } = usePaged<Brief>(`briefs?status=${status}`, focus?.q);
  const canManage = me.permissions.includes('brief.manage');

  async function decide(brief: Brief, next: 'approved' | 'rejected' | 'closed', verb: string) {
    const note = await askNote(`${verb} “${brief.title}”?`, verb);
    if (note === null) return;
    if (await run(() => reviewBrief(brief.id, next, note || undefined))) toast(`Brief ${next}`);
  }

  return (
    <>
      <PageHeader title="Campaign briefs" description="Review what brands ask for before creators see it.">
        <RefreshButton onClick={() => run()} />
      </PageHeader>
      <Segmented value={status} options={['submitted', 'approved', 'rejected', 'closed']} onChange={setStatus} />
      <div className="toolbar">
        <SearchField value={search} onChange={setSearch} placeholder="Search briefs" />
      </div>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="megaphone" title="No briefs here">Try another status or search.</Empty>}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      <ul className="cards">
        {rows?.map((b) => (
          <li key={b.id} className="card">
            <div className="detailhead">
              <div>
                <h2>{b.title}</h2>
                <span className="muted">{b.company_name}</span>
              </div>
              <Badge value={b.status} />
            </div>
            <ul className="facts">
              <li><span>budget</span><b>{b.currency} {b.budget}</b></li>
              <li><span>deadline</span><span>{b.deadline}</span></li>
            </ul>
            <details>
              <summary>Read the brief</summary>
              {([['Goals', b.goals], ['Deliverables', b.deliverables], ['Usage rights', b.usage_rights], ['Cancellation', b.cancellation_terms]] as const).map(([term, value]) => (
                <p key={term} className="message"><b>{term}:</b> {value}</p>
              ))}
            </details>
            {canManage && b.invites?.map((invite) => <Conversation key={invite.id} id={invite.id} status={invite.status} />)}
            {canManage && (
              <div className="actions">
                {b.status === 'submitted' && (
                  <>
                    <button className="primary" onClick={() => decide(b, 'approved', 'Approve')}>Approve</button>
                    <button className="danger" onClick={() => decide(b, 'rejected', 'Reject')}>Reject</button>
                  </>
                )}
                {b.status === 'approved' && <button onClick={() => decide(b, 'closed', 'Close')}>Close</button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
