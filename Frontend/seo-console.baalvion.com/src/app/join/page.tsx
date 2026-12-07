'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PRODUCT } from '@/lib/text';
import { useAction } from '@/lib/useLoad';
import { openWorkspace } from '@/lib/workspace';

const KEY = 'seo-invitation';

export default function JoinPage() {
  const router = useRouter();
  const { status, email, signOut } = useAuth();
  const { busy, error, run } = useAction();
  const [token, setToken] = useState<string | null>(null);

  // Kept for this tab so it survives the trip to the sign-in page.
  useEffect(() => {
    const fromLink = window.location.hash.slice(1);
    if (fromLink) {
      sessionStorage.setItem(KEY, fromLink);
      window.history.replaceState(null, '', window.location.pathname);
    }
    setToken(sessionStorage.getItem(KEY) ?? '');
  }, []);

  useEffect(() => {
    if (status === 'signed-out' && token) router.replace('/login?next=/join');
  }, [status, token, router]);

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="panel w-full max-w-md space-y-4 p-7">
        <h1 className="text-[28px]">Join {PRODUCT}</h1>
        {token === '' && <Notice tone="warn">Open the invitation link you were sent.</Notice>}
        {token && status === 'signed-in' && (
          <>
            <p>You are signed in as <strong>{email}</strong>.</p>
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex gap-3">
              <Button tone="primary" busy={busy} onClick={() => void run(async () => {
                const joined = await api<{ workspaceId: string }>('/invitations/accept', { method: 'POST', body: { token } });
                sessionStorage.removeItem(KEY);
                openWorkspace(joined.workspaceId);
              })}>Accept invitation</Button>
              <Button onClick={() => void signOut()}>Use another account</Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
