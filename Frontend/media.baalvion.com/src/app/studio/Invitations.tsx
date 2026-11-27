'use client';

import { useCallback, useEffect, useState } from 'react';
import { Deliverables } from '@/components/media/Deliverables';
import { Messages } from '@/components/media/Messages';
import { action, apiMessage, card, words } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

interface Invitation {
  id: number;
  fee: string;
  status: string;
  brand: { company_name: string; website: string };
  brief: { title: string; goals: string; deliverables: string; usage_rights: string; cancellation_terms: string; currency: string; deadline: string; open: boolean };
}

export function Invitations() {
  const [rows, setRows] = useState<Invitation[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(
    () => baalvion.get('/media/creator/invites').then((res) => setRows(res.data.data), (err) => setError(apiMessage(err))),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function answer(id: number, status: 'accepted' | 'declined') {
    if (!window.confirm(`${status === 'accepted' ? 'Accept' : 'Decline'} this invitation? You cannot change it afterwards.`)) return;
    try {
      await baalvion.patch(`/media/creator/invites/${id}`, { status });
      setError('');
      await load();
    } catch (err) {
      setError(apiMessage(err));
    }
  }

  return (
    <section className={card}>
      <h2 className="text-2xl">Brand invitations</h2>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      {rows?.length === 0 && <p className="mt-2 text-slate-600">No invitations yet.</p>}
      <ul className="mt-4 divide-y">
        {rows?.map(({ id, fee, status, brand, brief }) => (
          <li key={id} className="py-4">
            <p className="font-bold">{brief.title}</p>
            <p className="text-sm text-slate-600">
              {brand.company_name} · {brief.currency} {fee} · by {brief.deadline} · {words(status)}
            </p>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-semibold">Read the full brief</summary>
              <dl className="mt-2 space-y-2 whitespace-pre-wrap">
                {[['Goals', brief.goals], ['Deliverables', brief.deliverables], ['Usage rights', brief.usage_rights], ['Cancellation', brief.cancellation_terms], ['Company website', brand.website]].map(([term, value]) => (
                  <div key={term}>
                    <dt className="text-slate-500">{term}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </details>
            {status === 'invited' && brief.open && (
              <div className="mt-3 flex gap-3">
                <button type="button" className={action} onClick={() => answer(id, 'accepted')}>Accept</button>
                <button type="button" className="font-semibold underline" onClick={() => answer(id, 'declined')}>Decline</button>
              </div>
            )}
            {status === 'accepted' && <Deliverables inviteId={id} as="creator" />}
            {status !== 'declined' && <Messages inviteId={id} as="creator" />}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-slate-500">Accepting records your interest. Work starts only after a written agreement.</p>
    </section>
  );
}
