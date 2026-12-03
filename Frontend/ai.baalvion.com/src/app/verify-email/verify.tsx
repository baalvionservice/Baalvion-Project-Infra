'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { ErrorState, LoadingState } from '@/components/ui';
import { bff, session } from '@/lib/auth/session';
import { useIdentity } from '@/lib/auth/identity';
import { InviteReminder } from '@/components/team/invite-reminder';

export function Verify() {
  const token = useSearchParams().get('token');
  const { refresh } = useIdentity();
  const [state, setState] = useState<'pending' | 'ok' | 'failed' | 'missing'>(token ? 'pending' : 'missing');
  const ran = useRef(false);

  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    (async () => {
      const r = await bff('/auth/verify-email', { token });
      if (!r.ok) return setState('failed');
      // The current access token predates verification and still says unverified.
      // Through the session client, so it cannot collide with another renewal and end the session.
      await session.refreshSession().catch(() => {});
      await refresh(true);
      setState('ok');
    })();
  }, [token, refresh]);

  if (state === 'pending') return <LoadingState label="Verifying your email" rows={1} />;
  if (state === 'missing') return <ErrorState title="Link incomplete" message="This verification link is missing its token. Open the link from your email again." />;
  if (state === 'failed') return <ErrorState title="Could not verify" message="The link has expired or was already used. Sign in and request a new verification email from your dashboard." />;
  return (
    <div className="space-y-3">
      <div className="card flex gap-3 p-5 text-sm">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-ok" aria-hidden />
        <p>Your email is verified and your free monthly credits are ready. <Link href="/create" className="text-foreground underline">Start creating</Link>.</p>
      </div>
      <InviteReminder />
    </div>
  );
}
