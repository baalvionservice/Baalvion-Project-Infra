'use client';

import { useEffect, useState } from 'react';
import { card, words } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

export const STEPS = ['applied', 'screening', 'approved', 'onboarding', 'active'];

interface Todo {
  text: string;
  tab: string;
}

/** Where the creator stands, and what is waiting for them, read from their own records. */
export function Home({ status, managed, hasManager, accountId, open }: { status: string; managed: boolean; hasManager: boolean; accountId: string; open: (tab: string) => void }) {
  const [todos, setTodos] = useState<Todo[] | null>(null);
  const step = STEPS.indexOf(status);

  useEffect(() => {
    const read = (path: string) => baalvion.get(path).then((res) => res.data.data as Record<string, any>[], () => []);
    Promise.all([read('/media/creator/channels'), read('/media/creator/contracts'), read('/media/creator/invites')]).then(([channels, contracts, invites]) => {
      const list: Todo[] = [];
      if (!channels.length) list.push({ text: 'Add your channel so we can check it is yours.', tab: 'channels' });
      const unproved = channels.filter((c) => !c.verified_at).length;
      if (unproved) list.push({ text: `Put the code in your channel description to prove ownership (${unproved} waiting).`, tab: 'channels' });
      const unread = contracts.filter((c) => c.status === 'sent').length;
      if (unread) list.push({ text: `Read and answer ${unread === 1 ? 'an agreement' : `${unread} agreements`}.`, tab: 'agreements' });
      const asked = invites.filter((i) => i.status === 'invited' && i.brief?.open).length;
      if (asked) list.push({ text: `Answer ${asked === 1 ? 'a brand invitation' : `${asked} brand invitations`}.`, tab: 'invitations' });
      setTodos(list);
    });
  }, []);

  return (
    <>
      <section className={card}>
        <h2 className="text-2xl">Your status: {words(status)}</h2>
        {step >= 0 && (
          <ol className="mt-5 grid grid-cols-5 gap-2 text-xs">
            {STEPS.map((name, index) => (
              <li key={name} aria-current={index === step ? 'step' : undefined}>
                <span className={`block h-2 rounded-full ${index <= step ? 'bg-primary' : 'bg-slate-200'}`} />
                <span className={`mt-1 hidden sm:block ${index === step ? 'font-bold' : 'text-slate-500'}`}>{words(name)}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-4 text-sm text-slate-600">
          {managed ? 'Managed creator' : 'Independent creator'}
          {hasManager ? ' · A manager is assigned to you' : ''} · Account ID {accountId}
        </p>
      </section>
      <section className={card}>
        <h2 className="text-2xl">What to do next</h2>
        {todos?.length === 0 && <p className="mt-2 text-slate-600">Nothing is waiting for you. We will email you when something changes.</p>}
        <ul className="mt-3 divide-y">
          {todos?.map((todo) => (
            <li key={todo.text} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span>{todo.text}</span>
              <button type="button" onClick={() => open(todo.tab)} className="rounded-full border border-slate-300 px-5 py-1.5 text-sm font-bold">Open</button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
