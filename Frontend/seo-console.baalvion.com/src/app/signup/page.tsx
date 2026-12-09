'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Button, Field, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { authPost } from '@/lib/authApi';
import { PRODUCT } from '@/lib/text';
import { useAction } from '@/lib/useLoad';

export default function SignUpPage() {
  if (process.env.NEXT_PUBLIC_SIGNUP_OPEN !== 'true') return <main className="mx-auto max-w-md px-5 py-24"><Notice tone="warn">New accounts are not open yet.</Notice></main>;
  return <SignUpForm />;
}

function SignUpForm() {
  const router = useRouter();
  const { status, refresh } = useAuth();
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (status === 'signed-in') router.replace('/');
  }, [status, router]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    void run(async () => {
      await authPost('register', { fullName: value('fullName'), orgName: value('orgName'), email: value('email'), password: String(form.get('password')) });
      if (!(await refresh())) router.replace('/login');
    });
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-16">
      <p className="text-[22px] font-semibold text-ink">{PRODUCT}</p>
      <div className="panel mt-6 w-full max-w-sm p-7">
        <h1 className="text-[26px]">Create your account</h1>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Your name"><input name="fullName" autoComplete="name" required minLength={2} className="control" /></Field>
          <Field label="Business name"><input name="orgName" autoComplete="organization" required minLength={2} className="control" /></Field>
          <Field label="Email"><input name="email" type="email" autoComplete="email" required className="control" /></Field>
          <Field label="Password" hint="At least 8 characters"><input name="password" type="password" autoComplete="new-password" required minLength={8} className="control" /></Field>
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" tone="primary" busy={busy} className="w-full">Create account</Button>
        </form>
        <p className="mt-4 text-muted">Already have an account? <Link className="link" href="/login">Sign in</Link></p>
      </div>
    </main>
  );
}
