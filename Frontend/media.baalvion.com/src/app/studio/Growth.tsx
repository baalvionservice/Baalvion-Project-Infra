'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { action, apiMessage, card } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';
import { GUIDES } from '@/lib/media/guides';

export function Academy() {
  const [done, setDone] = useState<string[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(() => baalvion.get('/media/creator/lessons').then((res) => setDone(res.data.data), (err) => setError(apiMessage(err))), []);
  useEffect(() => {
    load();
  }, [load]);

  const complete = (slug: string) => baalvion.post('/media/creator/lessons', { slug }).then(load, (err) => setError(apiMessage(err)));

  return (
    <section className={card}>
      <h2 className="text-2xl">Creator academy</h2>
      <p className="mt-1 text-sm text-slate-500">{GUIDES.filter((g) => done.includes(g.slug)).length} of {GUIDES.length} read</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <ul className="mt-2 divide-y text-sm">
        {GUIDES.map((g) => (
          <li key={g.slug} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <Link href={`/guides/${g.slug}`} className="font-semibold text-primary underline">{g.title}</Link>
            {done.includes(g.slug) ? <span className="text-emerald-700">Read</span> : <button type="button" onClick={() => complete(g.slug)} className="underline">Mark as read</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Referrals() {
  const [data, setData] = useState<{ code: string; referred: number; used_a_code: boolean } | null>(null);
  const [message, setMessage] = useState('');
  const load = useCallback(() => baalvion.get('/media/creator/referrals').then((res) => setData(res.data.data), (err) => setMessage(apiMessage(err))), []);
  useEffect(() => {
    load();
  }, [load]);

  async function use(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await baalvion.post('/media/creator/referrals', Object.fromEntries(new FormData(event.currentTarget)));
      setMessage('Code recorded.');
      await load();
    } catch (err) {
      setMessage(apiMessage(err));
    }
  }

  if (!data) return null;
  return (
    <section className={card}>
      <h2 className="text-2xl">Invite creators</h2>
      <p className="mt-2 text-sm">Your code: <b>{data.code}</b> · {data.referred} joined with it.</p>
      <p className="text-sm text-slate-500">No reward is offered yet. If one is introduced, its terms will be published first.</p>
      {!data.used_a_code && (
        <form onSubmit={use} className="mt-3 flex flex-wrap gap-2">
          <input name="code" required aria-label="Referral code" placeholder="Did someone give you a code?" className="flex-1 rounded-lg border px-3 py-2 text-sm" />
          <button className={action}>Use code</button>
        </form>
      )}
      <p role="status" className="mt-2 text-sm">{message}</p>
    </section>
  );
}
