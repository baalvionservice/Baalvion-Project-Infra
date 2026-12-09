'use client';

import { useState } from 'react';
import { Button, Notice, Panel } from './ui';
import { useAuth } from '@/lib/auth';
import { authPost } from '@/lib/authApi';
import { useAction } from '@/lib/useLoad';

export function ConfirmEmail() {
  const { email, signOut } = useAuth();
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  return (
    <Panel title="Confirm your email" className="max-w-md">
      <div className="space-y-4 p-5">
        <p>We sent a link to <strong>{email}</strong>. Open it, then sign in again.</p>
        {error && <Notice tone="error">{error}</Notice>}
        {sent && <Notice>If the address has an unconfirmed account, a new link is on its way.</Notice>}
        <div className="flex gap-3">
          <Button tone="primary" busy={busy} onClick={() => void run(async () => { await authPost('resend-verification', { email }); setSent(true); })}>Send the link again</Button>
          <Button onClick={() => void signOut()}>Sign in again</Button>
        </div>
      </div>
    </Panel>
  );
}
