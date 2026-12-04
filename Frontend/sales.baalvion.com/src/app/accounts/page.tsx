'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Loading, SignedIn } from '@/components/gate';
import { Button, Notice, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Me, Workspace } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

function Accounts() {
  const router = useRouter();
  const { isOperator, signOut } = useAuth();
  const load = useCallback(() => api<Workspace[]>('/workspaces'), []);
  const { data, error } = useLoad(load);
  const loadMe = useCallback(() => api<Me>('/me'), []);
  const me = useLoad(loadMe).data;
  const sells = Boolean(me?.salesperson);

  useEffect(() => {
    if (!data || !me || isOperator || new URLSearchParams(window.location.search).has('choose')) return;
    if (sells) router.replace('/sales');
    else if (data.length === 1) router.replace(`/w/${data[0]!.id}`);
  }, [data, me, sells, isOperator, router]);

  return (
    <main className="mx-auto max-w-2xl px-5 py-14">
      <PageHeader title="Your accounts" actions={<Button onClick={() => void signOut()}>Sign out</Button>} />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {sells && !isOperator && <p className="mb-6"><Link href="/sales" className="link">Sales desk</Link></p>}
      {data && data.length === 0 && (
        <Notice>
          You are not part of any account yet. Ask your account owner or Baalvion for an invitation link.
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
      {isOperator && <p className="mt-10"><Link href="/sales" className="link">Sales desk</Link></p>}
    </main>
  );
}

export default function AccountsPage() {
  return (
    <SignedIn>
      <Accounts />
    </SignedIn>
  );
}
