'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { auth } from '@/lib/client';
import { Form } from './ui';

const go = () => {
  const next = new URLSearchParams(window.location.search).get('next') || '';
  // Only a path on this site: never follow a link to somewhere else after signing in.
  window.location.href = /^\/(creator|brand|admin|affiliate)$/.test(next) ? next : '/creator';
};

/** The part of the address that says where to go afterwards. */
const useQuery = () => {
  const [query, setQuery] = useState('');
  useEffect(() => setQuery(window.location.search), []);
  return query;
};

export function Login() {
  const query = useQuery();
  const [challenge, setChallenge] = useState<string>();
  if (challenge) {
    return <Form key="code" fields={[{ name: 'code', label: 'Six-digit code from your authenticator app', required: true, autoComplete: 'one-time-code' }]}
      submit="Confirm" onSubmit={async (v) => { await auth('mfa/challenge', { challengeToken: challenge, code: v.code }); go(); }} />;
  }
  return (
    <>
      <Form fields={[
        { name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'email' },
        { name: 'password', label: 'Password', type: 'password', required: true, autoComplete: 'current-password' },
      ]} submit="Sign in" onSubmit={async (v) => {
        const data = await auth('login', v);
        if (data.mfa_required) setChallenge(data.challengeToken); else go();
      }} />
      <p><Link href="/forgot-password">Forgot your password?</Link> · <Link href={`/register${query}`}>Create an account</Link></p>
    </>
  );
}

export function Register() {
  const query = useQuery();
  return (
    <>
      <Form fields={[
        { name: 'fullName', label: 'Your name', required: true, autoComplete: 'name' },
        { name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'email' },
        { name: 'password', label: 'Password', type: 'password', required: true, autoComplete: 'new-password', hint: 'At least 8 characters.' },
      ]} submit="Create account" onSubmit={async (v) => {
        const data = await auth('register', v);
        if (!data.accessToken) await auth('login', { email: v.email, password: v.password });
        go();
      }} />
      <p>Already have a Baalvion account? <Link href={`/login${query}`}>Sign in</Link></p>
    </>
  );
}

export const Forgot = () => (
  <Form fields={[{ name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'email' }]} submit="Send reset link"
    done="If an account exists for that email, a reset link is on its way." onSubmit={(v) => auth('forgot-password', v)} />
);

const linkToken = () => new URLSearchParams(window.location.search).get('token') || '';

const SignInLink = () => <p><Link href="/login">Go to sign in</Link></p>;

export const Reset = () => (
  <><Form fields={[{ name: 'password', label: 'New password', type: 'password', required: true, autoComplete: 'new-password' }]} submit="Set password"
    done="Password changed. You can sign in now." onSubmit={(v) => auth('reset-password', { token: linkToken(), password: v.password, newPassword: v.password })} /><SignInLink /></>
);

export const Verify = () => (
  <><Form fields={[]} submit="Verify my email" done="Email verified. You can sign in now." onSubmit={() => auth('verify-email', { token: linkToken() })} /><SignInLink /></>
);
