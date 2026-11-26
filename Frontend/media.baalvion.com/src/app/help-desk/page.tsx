'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { action, apiMessage, card, field } from '@/components/media/dashboard';
import { useAuth } from '@/contexts/AuthContext';
import { baalvion } from '@/lib/baalvion';

const CATEGORIES = ['account', 'channel', 'copyright', 'campaign', 'payment', 'privacy', 'other'];

interface Ticket {
  id: number;
  subject: string;
  category: string;
  status: string;
  messages: { id: number; from_staff: boolean; body: string }[];
}

export default function HelpDeskPage() {
  const { currentUser, loading } = useAuth();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(
    () => baalvion.get('/media/tickets').then((res) => setTickets(res.data.data), (err) => setMessage(apiMessage(err))),
    [],
  );

  useEffect(() => {
    if (!loading && currentUser) load();
  }, [loading, currentUser, load]);

  async function send(event: FormEvent<HTMLFormElement>, path: string, done: string) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await baalvion.post(path, Object.fromEntries(new FormData(form)));
      form.reset();
      setMessage(done);
      await load();
    } catch (err) {
      setMessage(apiMessage(err));
    }
  }

  return (
    <main id="main-content" className="min-h-[70vh] bg-[#121214] px-4 py-12 text-white">
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-4xl md:text-5xl">Support</h1>
        {!loading && !currentUser && (
          <p><Link href="/auth/login?redirect=/help-desk" className="underline">Sign in</Link> to ask for support.</p>
        )}
        <p role="status" className="rounded-xl bg-violet-900 px-4 py-2 empty:hidden">{message}</p>

        {currentUser && (
          <>
            <form onSubmit={(e) => send(e, '/media/tickets', 'Request sent.')} className={`${card} space-y-4 text-sm font-medium`}>
              <h2 className="text-2xl">New request</h2>
              <label className="block">Reply email<input name="email" type="email" required defaultValue={currentUser.email} className={field} /></label>
              <label className="block">
                About
                <select name="category" className={field}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
              </label>
              <label className="block">Subject<input name="subject" required minLength={5} maxLength={160} className={field} /></label>
              <label className="block">What happened?<textarea name="body" required minLength={2} maxLength={4000} rows={5} className={field} /></label>
              <p className="font-normal text-slate-500">Never include a password or sign-in code.</p>
              <button className={action}>Send request</button>
            </form>

            {tickets?.map((t) => (
              <section key={t.id} className={card}>
                <p className="font-bold">{t.subject}</p>
                <p className="text-sm text-slate-500">#{t.id} · {t.category} · {t.status === 'waiting' ? 'waiting for you' : t.status}</p>
                <ul className="mt-3 space-y-2 text-sm">
                  {t.messages.map((m) => (
                    <li key={m.id} className={`whitespace-pre-wrap rounded-xl p-3 ${m.from_staff ? 'bg-violet-100' : 'bg-slate-100'}`}>
                      <b>{m.from_staff ? 'Support' : 'You'}:</b> {m.body}
                    </li>
                  ))}
                </ul>
                <form onSubmit={(e) => send(e, `/media/tickets/${t.id}/messages`, 'Reply sent.')} className="mt-3 flex gap-2">
                  <input name="body" required minLength={2} maxLength={4000} aria-label="Reply" placeholder="Reply" className="flex-1 rounded-lg border px-3 py-2 text-sm" />
                  <button className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-bold text-white">Send</button>
                </form>
              </section>
            ))}
          </>
        )}
      </div>
    </main>
  );
}
