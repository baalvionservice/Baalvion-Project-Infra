'use client';

import { useEffect, useState } from 'react';
import { fetchPage, type Me } from '@/lib/api';
import { plannedFor } from '@/lib/modules';

type View = 'inbox' | 'creators' | 'brands' | 'briefs' | 'support' | 'rights' | 'privacy';

const QUEUES: { permission: string; label: string; path: string; view: View }[] = [
  { permission: 'enquiry.membership.read', label: 'New membership applications', path: '/brand-bff/enquiries?type=membership&status=new', view: 'inbox' },
  { permission: 'enquiry.service.read', label: 'New service requests', path: '/brand-bff/enquiries?type=service&status=new', view: 'inbox' },
  { permission: 'enquiry.contact.read', label: 'New messages', path: '/brand-bff/enquiries?type=contact&status=new', view: 'inbox' },
  { permission: 'creator.read', label: 'Creators waiting for approval', path: '/brand-bff/media-creators?status=applied', view: 'creators' },
  { permission: 'brand.read', label: 'Brands waiting for verification', path: 'brands?status=pending', view: 'brands' },
  { permission: 'brief.read', label: 'Briefs waiting for review', path: 'briefs?status=submitted', view: 'briefs' },
  { permission: 'ticket.read', label: 'Open support requests', path: 'tickets?status=open', view: 'support' },
  { permission: 'rights.read', label: 'New copyright cases', path: 'cases?status=open', view: 'rights' },
  { permission: 'privacy.manage', label: 'Open data deletion requests', path: 'privacy?status=open', view: 'privacy' },
];

export function Overview({ me, open }: { me: Me; open: (view: View) => void }) {
  const [totals, setTotals] = useState<Record<string, number>>({});
  const queues = QUEUES.filter((q) => me.permissions.includes(q.permission));
  const planned = plannedFor(me.role ?? '');

  useEffect(() => {
    for (const q of QUEUES.filter((item) => me.permissions.includes(item.permission))) {
      fetchPage(`${q.path}&limit=1`).then(
        ({ total }) => setTotals((current) => ({ ...current, [q.label]: total })),
        () => undefined,
      );
    }
  }, [me]);

  return (
    <>
      <div className="title"><h1>Overview</h1></div>
      {queues.length === 0 && <p className="muted">There is no queue for your role.</p>}
      <section className="stats" aria-label="Waiting for action">
        {queues.map((q) => (
          <button key={q.label} className="stat" onClick={() => open(q.view)}>
            <b>{totals[q.label]?.toLocaleString() ?? '–'}</b>
            <span>{q.label}</span>
          </button>
        ))}
      </section>
      {planned.length > 0 && (
        <>
          <h2 className="gap">Not built yet for your role</h2>
          <ul className="planned">
            {planned.map((m) => (
              <li key={m.name} className="card">
                <b>{m.name}</b>
                <p>{m.will}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
