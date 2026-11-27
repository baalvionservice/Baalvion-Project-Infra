'use client';

import { useEffect, useState } from 'react';
import { apiMessage, card, downloadCsv, words } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

interface Line {
  id: number;
  title: string;
  status: string;
  currency: string;
  budget: string;
  deadline: string;
  invited: number;
  accepted: number;
  committed: string;
  submitted: number;
  approved: number;
  links: { creator: string; link: string }[];
}

const download = (lines: Line[]) =>
  downloadCsv('baalvion-media-campaigns.csv', [
    ['Campaign', 'Status', 'Currency', 'Budget', 'Deadline', 'Invited', 'Accepted', 'Fees accepted', 'Work submitted', 'Work approved', 'Approved links'],
    ...lines.map((l) => [l.title, l.status, l.currency, l.budget, l.deadline, l.invited, l.accepted, l.committed, l.submitted, l.approved, l.links.map((x) => x.link).join(' ')]),
  ]);

export function Report() {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    baalvion.get('/media/brand/report').then((res) => setLines(res.data.data), (err) => setError(apiMessage(err)));
  }, []);

  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl">Campaign report</h2>
        {lines && lines.length > 0 && <button type="button" onClick={() => download(lines)} className="font-bold text-primary underline">Download (CSV)</button>}
      </div>
      <p className="mt-1 text-sm text-slate-500">Counted from your invitations and the work creators submitted. Views and audience figures are not collected.</p>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      {lines?.length === 0 && <p className="mt-3 text-slate-600">No campaigns yet.</p>}
      <ul className="mt-3 divide-y">
        {lines?.map((l) => (
          <li key={l.id} className="py-4">
            <p className="font-bold">{l.title} <span className="text-sm font-normal text-slate-500">· {words(l.status)} · by {l.deadline}</span></p>
            <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {([['Invited', l.invited], ['Accepted', l.accepted], ['Work approved', `${l.approved} of ${l.submitted}`], ['Fees accepted', `${l.currency} ${l.committed}`], ['Budget', `${l.currency} ${l.budget}`]] as const).map(([term, value]) => (
                <div key={term}>
                  <dt className="text-xs text-slate-500">{term}</dt>
                  <dd className="text-lg font-extrabold">{value}</dd>
                </div>
              ))}
            </dl>
            {l.links.length > 0 && (
              <ul className="mt-2 text-sm">
                {l.links.map((x) => (
                  <li key={x.link}>{x.creator}: <a href={x.link} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline">{x.link}</a></li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
