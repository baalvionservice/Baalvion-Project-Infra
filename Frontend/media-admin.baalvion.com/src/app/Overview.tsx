'use client';

import { useEffect, useState } from 'react';
import { listEnquiries, type Enquiry, type Me } from '@/lib/api';
import { plannedFor } from '@/lib/modules';

const KINDS = [
  ['membership', 'New membership applications'],
  ['service', 'New service and brand requests'],
  ['contact', 'New messages'],
] as const;

export function Overview({ me, openInbox }: { me: Me; openInbox: () => void }) {
  const [rows, setRows] = useState<Enquiry[] | null>(null);
  const kinds = KINDS.filter(([type]) => me.permissions.includes(`enquiry.${type}.read`));
  const hasInbox = kinds.length > 0;
  const planned = plannedFor(me.role ?? '');

  useEffect(() => {
    if (hasInbox) listEnquiries().then(setRows, () => setRows(null));
  }, [hasInbox]);

  return (
    <>
      <div className="title"><h1>Overview</h1></div>
      {hasInbox ? (
        <section className="stats" aria-label="Waiting for review">
          {kinds.map(([type, label]) => (
            <button key={type} className="stat" onClick={openInbox}>
              <b>{rows ? rows.filter((r) => r.type === type && r.status === 'new').length : '–'}</b>
              <span>{label}</span>
            </button>
          ))}
        </section>
      ) : (
        <p className="muted">There is no queue for your role yet.</p>
      )}
      {planned.length > 0 && (
        <>
          <h2 className="gap">Not built yet for your role</h2>
          <ul className="planned">
            {planned.map((m) => (
              <li key={m.name} className="card">
                <b>{m.name}</b>
                <span className="tag">phase {m.phase}</span>
                <p>{m.will}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
