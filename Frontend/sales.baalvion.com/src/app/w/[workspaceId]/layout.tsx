'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { Loading, SignedIn } from '@/components/gate';
import { Shell } from '@/components/shell';
import { Notice } from '@/components/ui';
import { api } from '@/lib/api';
import type { Workspace } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { WorkspaceContext } from '@/lib/workspace';

function Account({ children }: { children: React.ReactNode }) {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const load = useCallback(async () => (await api<Workspace[]>('/workspaces')).find((w) => w.id === workspaceId) ?? false, [workspaceId]);
  const { data, error, reload } = useLoad(load);

  const value = useMemo(
    () =>
      data
        ? {
            workspace: data,
            base: `/workspaces/${data.id}`,
            path: `/w/${data.id}`,
            canManage: data.role !== 'sales',
            reload,
          }
        : null,
    [data, reload],
  );

  if (error) return <main className="mx-auto max-w-lg px-5 py-24"><Notice tone="error">{error}</Notice></main>;
  if (data === null) return <main className="mx-auto max-w-lg px-5 py-24"><Loading /></main>;
  if (!value) {
    return (
      <main className="mx-auto max-w-lg px-5 py-24">
        <h1 className="text-[26px] font-semibold">Account not found</h1>
        <p className="mt-3"><Link href="/accounts?choose=1" className="link">See your accounts</Link></p>
      </main>
    );
  }
  return (
    <WorkspaceContext.Provider value={value}>
      <Shell>{children}</Shell>
    </WorkspaceContext.Provider>
  );
}

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <SignedIn>
      <Account>{children}</Account>
    </SignedIn>
  );
}
