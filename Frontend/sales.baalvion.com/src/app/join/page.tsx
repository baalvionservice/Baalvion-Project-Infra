'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Field, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { BFF, session } from '@/lib/session';
import { PRODUCT, formatDate } from '@/lib/text';
import type { InvitePreview } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

// Kept for this tab only, so that a reload or a detour through sign-in does not lose it.
const KEPT = 'sales:invitation';
const TYPED_NAME = 'sales:invitation-name';

function useToken() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const fromLink = window.location.hash.slice(1);
    if (fromLink) {
      sessionStorage.setItem(KEPT, fromLink);
      window.history.replaceState(null, '', window.location.pathname);
    }
    setToken(fromLink || sessionStorage.getItem(KEPT) || '');
  }, []);
  return token;
}

async function createAccount(fullName: string, email: string, password: string) {
  const response = await fetch(`${BFF}/auth/register`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName, email, password }),
  });
  if (response.ok) return;
  if (response.status === 409) throw new Error('That email already has an account. Choose “I have an account”.');
  if (response.status === 400) throw new Error('Check the email, and use a password of at least 8 characters.');
  if (response.status === 429) throw new Error('Too many attempts. Wait a minute and try again.');
  throw new Error('The account could not be created. Try again shortly.');
}

function Identify() {
  const { refresh } = useAuth();
  const { busy, error, run } = useAction();
  const [isNew, setNew] = useState(true);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    void run(async () => {
      if (isNew) {
        const fullName = String(form.get('fullName')).trim();
        await createAccount(fullName, email, password);
        sessionStorage.setItem(TYPED_NAME, fullName);
      } else {
        let result: { mfaRequired?: boolean; mfaEnrollmentRequired?: boolean };
        try {
          result = (await session.login(email, password)) as typeof result;
        } catch {
          throw new Error('Sign-in did not work. Check the email and password.');
        }
        if (result.mfaRequired || result.mfaEnrollmentRequired) {
          window.location.assign('/login?next=/join');
          return;
        }
      }
      if (!(await refresh())) throw new Error('Sign-in did not complete. Try again.');
    });
  }

  const choice = (value: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={isNew === value}
      onClick={() => setNew(value)}
      className={`border-b-2 pb-1 font-medium ${isNew === value ? 'border-accent text-ink' : 'border-transparent text-muted'}`}
    >
      {label}
    </button>
  );

  return (
    <>
      <p className="mt-2 text-muted">First create your sign-in, or use the one you already have.</p>
      <div className="mt-6 flex gap-6">{choice(true, 'New account')}{choice(false, 'I have an account')}</div>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {isNew && <Field label="Your name"><input name="fullName" autoComplete="name" required minLength={2} maxLength={120} className="control" /></Field>}
        <Field label="Email"><input name="email" type="email" autoComplete="email" required className="control" /></Field>
        <Field label="Password" hint={isNew ? 'At least 8 characters' : undefined}>
          <input name="password" type="password" autoComplete={isNew ? 'new-password' : 'current-password'} required minLength={isNew ? 8 : undefined} maxLength={128} className="control" />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" tone="primary" busy={busy} className="w-full">{isNew ? 'Create account' : 'Sign in'}</Button>
      </form>
    </>
  );
}

const offer = (p: InvitePreview) => {
  if (p.kind === 'salesperson') return `Join the Baalvion sales team as ${p.name}, covering ${p.areas?.join(', ')}.`;
  if (p.kind === 'customer') return `Open the account for ${p.businessName}. You will be its owner.`;
  return `Join ${p.businessName} as ${p.role === 'owner' ? 'an owner' : p.role === 'manager' ? 'a manager' : 'sales staff'}.`;
};

function Accept({ token }: { token: string }) {
  const router = useRouter();
  const { email, refresh } = useAuth();
  const load = useCallback(() => api<InvitePreview>('/invitations/preview', { method: 'POST', body: { token } }), [token]);
  const { data, error } = useLoad(load);
  const action = useAction();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name')).trim();
    void action.run(async () => {
      const result = await api<{ workspaceId?: string }>('/invitations/accept', { method: 'POST', body: { token, name } });
      sessionStorage.removeItem(KEPT);
      sessionStorage.removeItem(TYPED_NAME);
      router.replace(result.workspaceId ? `/w/${result.workspaceId}` : '/sales');
    });
  }

  return (
    <>
      <p className="mt-2 text-muted">Signed in as {email}. <button type="button" onClick={() => void session.logout().then(refresh)} className="link">Use another account</button></p>
      {error && <div className="mt-6"><Notice tone="error">{error}</Notice></div>}
      {!data && !error && <Loading />}
      {data && (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <p className="border-y border-line py-4 text-[18px] leading-snug text-ink">{offer(data)}</p>
          <Field label="Your name" hint="Shown to the people you work with">
            <input name="name" autoComplete="name" required minLength={2} maxLength={120} defaultValue={data.name ?? sessionStorage.getItem(TYPED_NAME) ?? ''} className="control" />
          </Field>
          {action.error && <Notice tone="error">{action.error}</Notice>}
          <Button type="submit" tone="primary" busy={action.busy} className="w-full">Accept</Button>
          <p className="text-[13px] text-muted">This link can be used until {formatDate(data.expiresAt)}.</p>
        </form>
      )}
    </>
  );
}

export default function Join() {
  const token = useToken();
  const { status } = useAuth();
  return (
    <main className="mx-auto max-w-sm px-6 py-16">
      <p className="font-display text-[17px] font-semibold text-ink">{PRODUCT}</p>
      <h1 className="mt-8 text-[30px] font-semibold tracking-[-0.015em]">You are invited</h1>
      {token === null || status === 'loading' ? (
        <Loading />
      ) : token === '' ? (
        <div className="mt-6"><Notice tone="warn">Open the full invitation link you were sent.</Notice></div>
      ) : status === 'signed-in' ? (
        <Accept token={token} />
      ) : (
        <Identify />
      )}
    </main>
  );
}
