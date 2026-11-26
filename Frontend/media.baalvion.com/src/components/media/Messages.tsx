'use client';

import { useState, type FormEvent } from 'react';
import { apiMessage } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

interface Message { id: number; side: 'brand' | 'creator'; body: string }

/** The conversation about one invitation. Loaded only when opened. */
export function Messages({ inviteId, as }: { inviteId: number; as: 'creator' | 'brand' }) {
  const [rows, setRows] = useState<Message[] | null>(null);
  const [error, setError] = useState('');
  const path = `/media/${as}/invites/${inviteId}/messages`;

  const load = () => baalvion.get(path).then((res) => { setRows(res.data.data); setError(''); }, (err) => setError(apiMessage(err)));

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const res = await baalvion.post(path, { body: new FormData(form).get('body') });
      setRows(res.data.data);
      form.reset();
      setError('');
    } catch (err) {
      setError(apiMessage(err));
    }
  }

  return (
    <details className="mt-2 text-sm" onToggle={(e) => e.currentTarget.open && load()}>
      <summary className="cursor-pointer font-semibold">Messages</summary>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {rows?.length === 0 && <p className="mt-1 text-slate-500">No messages yet.</p>}
      <ul className="mt-2 space-y-1">
        {rows?.map((m) => (
          <li key={m.id} className={`whitespace-pre-wrap rounded-lg px-3 py-2 ${m.side === as ? 'bg-violet-100' : 'bg-slate-100'}`}>
            <b>{m.side === as ? 'You' : m.side === 'brand' ? 'Brand' : 'Creator'}:</b> {m.body}
          </li>
        ))}
      </ul>
      <form onSubmit={send} className="mt-2 flex gap-2">
        <input name="body" required maxLength={2000} aria-label="Message" placeholder="Write a message" className="flex-1 rounded-lg border px-3 py-2" />
        <button className="rounded-lg bg-slate-950 px-4 py-2 font-bold text-white">Send</button>
      </form>
    </details>
  );
}
