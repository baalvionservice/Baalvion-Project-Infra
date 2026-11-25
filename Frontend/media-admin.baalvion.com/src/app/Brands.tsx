'use client';

import { useCallback, useEffect, useState } from 'react';
import { listBrands, listBriefs, reviewBrand, reviewBrief, type Brand, type Brief, type Me } from '@/lib/api';

function useRows<T>(load: () => Promise<T[]>) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState('');
  const run = useCallback(
    async (change?: () => Promise<unknown>) => {
      try {
        await change?.();
        setRows(await load());
        setError('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong');
      }
    },
    [load],
  );
  useEffect(() => {
    run();
  }, [run]);
  return { rows, error, run };
}

const ask = () => window.prompt('Note for the record (the brand sees notes on briefs)') ?? undefined;

export function Brands({ me }: { me: Me }) {
  const { rows, error, run } = useRows<Brand>(listBrands);
  const canManage = me.permissions.includes('brand.manage');
  return (
    <>
      <div className="title"><h1>Brands</h1><button onClick={() => run()}>Refresh</button></div>
      <p className="muted">Check that the website belongs to the company and the email is on its domain before verifying.</p>
      {error && <p role="alert" className="error">{error}</p>}
      {rows?.length === 0 && <p className="muted">No brands yet.</p>}
      <ul className="planned">
        {rows?.map((b) => (
          <li key={b.id} className="card">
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

export function Briefs({ me }: { me: Me }) {
  const { rows, error, run } = useRows<Brief>(listBriefs);
  const canManage = me.permissions.includes('brief.manage');
  return (
    <>
      <div className="title"><h1>Campaign briefs</h1><button onClick={() => run()}>Refresh</button></div>
      {error && <p role="alert" className="error">{error}</p>}
      {rows?.length === 0 && <p className="muted">No briefs yet.</p>}
      <ul className="planned">
        {rows?.map((b) => (
          <li key={b.id} className="card">
            <b>{b.title}</b> <span className="tag">{b.status}</span>
            <p>{b.company_name} · {b.currency} {b.budget} · by {b.deadline}</p>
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
