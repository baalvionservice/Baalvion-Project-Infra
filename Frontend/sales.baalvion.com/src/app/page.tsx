'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Loading, SignedIn } from '@/components/gate';
import { Button, Field, Notice, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Workspace } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

function NewAccount({ onCreated }: { onCreated: () => Promise<void> }) {
  const { userId } = useAuth();
  const { busy, error, run } = useAction();
  const [created, setCreated] = useState('');

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const name = String(form.get('name')).trim();
    setCreated('');
    void run(async () => {
      await api('/workspaces', {
        method: 'POST',
        body: { name, ownerUserId: String(form.get('owner')).trim(), isDemo: form.get('demo') === 'on' },
      });
      setCreated(name);
      element.reset();
      await onCreated();
    });
  }

  return (
    <section className="panel mt-10">
      <h2 className="panel-title">New customer account (platform staff)</h2>
      <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-2">
        <Field label="Business name"><input name="name" required minLength={2} maxLength={120} className="control" /></Field>
        <Field label="Owner’s account ID"><input name="owner" required defaultValue={userId} className="control font-mono" /></Field>
        <label className="flex items-center gap-2"><input type="checkbox" name="demo" /> Demo account (never contacts anyone)</label>
        <div className="sm:text-right"><Button type="submit" tone="primary" busy={busy}>Create account</Button></div>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        {created && <div className="sm:col-span-2"><Notice>Created “{created}”. Its owner sees it the next time they sign in.</Notice></div>}
      </form>
    </section>
  );
}

function Accounts() {
  const router = useRouter();
  const { userId, isOperator, signOut } = useAuth();
  const load = useCallback(() => api<Workspace[]>('/workspaces'), []);
  const { data, error, reload } = useLoad(load);

  useEffect(() => {
    const choosing = new URLSearchParams(window.location.search).has('choose');
    if (data?.length === 1 && !choosing && !isOperator) router.replace(`/w/${data[0]!.id}`);
  }, [data, isOperator, router]);

  return (
    <main className="mx-auto max-w-2xl px-5 py-14">
      <PageHeader title="Your accounts" actions={<Button onClick={() => void signOut()}>Sign out</Button>} />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && data.length === 0 && (
        <Notice>
          You are not part of any account yet. Send this ID to your account owner or to Baalvion:{' '}
          <strong className="break-all font-mono">{userId}</strong>
        </Notice>
      )}
      {data && data.length > 0 && (
        <ul className="panel divide-y divide-line">
          {data.map((w) => (
            <li key={w.id}>
              <Link href={`/w/${w.id}`} className="flex items-center justify-between gap-4 px-4 py-4 hover:bg-ground">
                <span className="font-medium text-ink">{w.name}</span>
                <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-muted">{w.isDemo ? 'demo · ' : ''}{w.role}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {isOperator && (
        <>
          <p className="mt-10 flex flex-wrap gap-6">
            <Link href="/platform/compliance" className="link">Compliance review</Link>
            <Link href="/platform/costs" className="link">Costs and prices</Link>
          </p>
          <NewAccount onCreated={reload} />
        </>
      )}
    </main>
  );
}

export default function Home() {
  return (
    <SignedIn>
      <Accounts />
    </SignedIn>
  );
}
