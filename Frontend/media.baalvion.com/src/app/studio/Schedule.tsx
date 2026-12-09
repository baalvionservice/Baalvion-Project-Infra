'use client';

import { useEffect, useState } from 'react';
import { apiMessage, card, words } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

interface Production {
  id: number;
  title: string;
  kind: string;
  status: string;
  platform: string | null;
  due_date: string | null;
  publish_at: string | null;
  published_url: string | null;
}

export function Schedule() {
  const [rows, setRows] = useState<Production[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    baalvion.get('/media/creator/productions').then((res) => setRows(res.data.data), (err) => setError(apiMessage(err)));
  }, []);

  return (
    <section className={card}>
      <h2 className="text-2xl">Your production schedule</h2>
      <p className="mt-1 text-sm text-slate-500">Content our team is producing with you.</p>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      {rows?.length === 0 && <p className="mt-3 text-slate-600">Nothing is scheduled yet.</p>}
      <ul className="mt-3 divide-y">
        {rows?.map((p) => (
          <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
            <div>
              <p className="font-bold">{p.title}</p>
              <p className="text-sm text-slate-600">{[words(p.kind), p.platform && words(p.platform)].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="text-right text-sm">
              <p className="font-bold text-primary">{words(p.status)}</p>
              {p.published_url ? (
                <a href={p.published_url} target="_blank" rel="noopener noreferrer" className="underline">See it published</a>
              ) : p.publish_at ? (
                <p>Publishes {new Date(p.publish_at).toLocaleString()}</p>
              ) : p.due_date ? (
                <p>Due {new Date(`${p.due_date}T00:00:00`).toLocaleDateString()}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
