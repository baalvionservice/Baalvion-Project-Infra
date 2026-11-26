'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { action, apiMessage, card, field } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

interface Member { id: number; label: string; role: string; joined: boolean }

export function Team() {
  const [rows, setRows] = useState<Member[]>([]);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => baalvion.get('/media/brand/team').then((res) => setRows(res.data.data), (err) => setError(apiMessage(err))), []);
  useEffect(() => {
    load();
  }, [load]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const res = await baalvion.post('/media/brand/team', Object.fromEntries(new FormData(form)));
      setCode(res.data.data.code);
      setError('');
      form.reset();
      await load();
    } catch (err) {
      setError(apiMessage(err));
    }
  }

  async function remove(member: Member) {
    if (!window.confirm(`Remove ${member.label}?`)) return;
    await baalvion.delete(`/media/brand/team/${member.id}`).catch((err) => setError(apiMessage(err)));
    await load();
  }

  return (
    <section className={card}>
      <h2 className="text-2xl">Your team</h2>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <ul className="mt-2 divide-y text-sm">
        {rows.map((m) => (
          <li key={m.id} className="flex justify-between py-2">
            <span>{m.label} · {m.role} · {m.joined ? 'joined' : 'invited'}</span>
            <button type="button" onClick={() => remove(m)} className="font-semibold text-red-700 underline">Remove</button>
          </li>
        ))}
      </ul>
      {code && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">
          Give this code to your colleague. It works once, for 7 days, and is not shown again: <b className="break-all">{code}</b>
        </p>
      )}
      <form onSubmit={invite} className="mt-3 grid gap-2 sm:grid-cols-3">
        <input name="label" required minLength={2} maxLength={120} aria-label="Colleague name" placeholder="Colleague’s name" className={field} />
        <select name="role" aria-label="Team role" className={field}>
          <option value="manager">Can manage campaigns</option>
          <option value="viewer">Can only view</option>
        </select>
        <button className={action}>Create invitation</button>
      </form>
    </section>
  );
}

export function JoinTeam({ onJoined }: { onJoined: () => void }) {
  const [error, setError] = useState('');
  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await baalvion.post('/media/brand/team/join', Object.fromEntries(new FormData(event.currentTarget)));
      onJoined();
    } catch (err) {
      setError(apiMessage(err));
    }
  }
  return (
    <section className={card}>
      <h2 className="text-xl">Joining a company that is already here?</h2>
      <form onSubmit={join} className="mt-3 flex flex-wrap gap-2">
        <input name="code" required minLength={10} aria-label="Invitation code" placeholder="Invitation code" className="flex-1 rounded-lg border px-3 py-2" />
        <button className={action}>Join</button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}
