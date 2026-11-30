'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api/client';
import { useIdentity } from '@/lib/auth/identity';
import { useWorkspaces, type Workspace } from '@/lib/workspaces';
import { forgetInvite, rememberInvite } from '@/lib/pending-invite';
import { Button, ButtonLink, ErrorState, LoadingState, PageHeader } from '@/components/ui';

export function Join() {
  const token = useSearchParams().get('token') ?? '';
  const router = useRouter();
  const { status } = useIdentity();
  const { reload, select } = useWorkspaces();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (token) rememberInvite(token); }, [token]);

  async function accept() {
    setBusy(true);
    setError(null);
    const r = await api.post<Workspace>('/workspaces/invites/accept', { token });
    setBusy(false);
    if (!r.ok) {
      // A used or expired invitation should stop being offered.
      if (r.error.status === 404 || r.error.status === 409 || r.error.status === 410) forgetInvite();
      return setError(r.error.message);
    }
    forgetInvite();
    await reload();
    select(r.data.id);
    router.push('/dashboard/team');
  }

  const back = encodeURIComponent(`/team/join?token=${token}`);
  return (
    <>
      <PageHeader eyebrow="Invitation" title="Join a team on Baalvion AI" description="Joining lets you see the team's shared content. What you may change and spend depends on the role you were given." />
      {!token ? <ErrorState title="No invitation here" message="Open the full link you were sent." />
        : status === 'loading' ? <LoadingState rows={2} />
        : status === 'signed-out' ? (
          <div className="flex gap-3"><ButtonLink href={`/login?next=${back}`}>Sign in to join</ButtonLink><ButtonLink href={`/register?next=${back}`} variant="secondary">Create an account</ButtonLink></div>
        ) : (
          <div className="space-y-4">
            <Button onClick={accept} loading={busy}>Accept invitation</Button>
            {error && <ErrorState title="Not joined" message={error} />}
          </div>
        )}
    </>
  );
}
