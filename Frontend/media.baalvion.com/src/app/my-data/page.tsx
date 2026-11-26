'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { action, apiMessage, card, field } from '@/components/media/dashboard';
import { useAuth } from '@/contexts/AuthContext';
import { baalvion } from '@/lib/baalvion';

interface Deletion { status: string; due_at: string; outcome?: string | null }

export default function MyDataPage() {
  const { currentUser, loading } = useAuth();
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!loading && currentUser) {
      baalvion.get('/media/account/deletion').then((res) => setDeletion(res.data.data), (err) => setMessage(apiMessage(err)));
    }
  }, [loading, currentUser]);

  async function download() {
    try {
      const res = await baalvion.get('/media/account/export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(res.data.data, null, 2)], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href: url, download: 'baalvion-media-data.json' }).click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage(apiMessage(err));
    }
  }

  async function requestDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email');
    try {
      const res = await baalvion.post('/media/account/deletion', { email });
      setDeletion(res.data.data);
      setMessage('Request received.');
    } catch (err) {
      setMessage(apiMessage(err));
    }
  }

  return (
    <main id="main-content" className="min-h-[70vh] bg-[#121214] px-4 py-12 text-white">
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="text-4xl">Your data</h1>
        {!loading && !currentUser && <p><Link href="/auth/login?redirect=/my-data" className="underline">Sign in</Link> to manage your data.</p>}
        <p role="status" className="empty:hidden rounded-xl bg-violet-900 px-4 py-2">{message}</p>
        {currentUser && (
          <>
            <section className={card}>
              <h2 className="text-2xl">Download</h2>
              <p className="mt-1 text-sm text-slate-600">A copy of what Baalvion Media holds about your account.</p>
              <button type="button" onClick={download} className={`${action} mt-3`}>Download my data</button>
            </section>
            <section className={card}>
              <h2 className="text-2xl">Delete</h2>
              <p className="mt-1 text-sm text-slate-600">We act within 7 days. Some records, such as payments and contracts, may have to be kept by law; we will tell you which.</p>
              {deletion?.status === 'open' ? (
                <p className="mt-3 font-semibold">Requested. Due by {new Date(deletion.due_at).toLocaleDateString()}.</p>
              ) : (
                <form onSubmit={requestDeletion} className="mt-3 space-y-2">
                  {deletion && <p className="text-sm">Last request: {deletion.status}. {deletion.outcome}</p>}
                  <input name="email" type="email" required defaultValue={currentUser.email} aria-label="Reply email" className={field} />
                  <button className={action}>Ask for deletion</button>
                </form>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
