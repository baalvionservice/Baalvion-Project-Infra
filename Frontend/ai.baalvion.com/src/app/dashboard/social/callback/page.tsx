'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api/client';
import { ErrorState, LoadingState, PageHeader } from '@/components/ui';

// Where a social platform sends the person back after they allow (or refuse) the connection.
function Finish() {
  const search = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    // The code works once; React must not send it twice.
    if (sent.current) return;
    sent.current = true;
    const code = search.get('code');
    const state = search.get('state');
    if (search.get('error') || !code || !state) {
      setError(search.get('error') ? 'The connection was not allowed on the platform.' : 'This link is missing its sign-in details.');
      return;
    }
    api.post<{ workspaceId: string }>('/social/callback', { code, state }).then((r) => {
      if (!r.ok) return setError(r.error.message);
      router.replace(`/dashboard/social/accounts?ws=${r.data.workspaceId}`);
    });
  }, [search, router]);

  if (!error) return <LoadingState rows={3} />;
  return (
    <>
      <ErrorState title="Not connected" message={error} />
      <p className="mt-4 text-sm"><Link href="/dashboard/social/accounts" className="underline">Back to accounts</Link></p>
    </>
  );
}

export default function CallbackPage() {
  return (
    <>
      <PageHeader eyebrow="Social studio" title="Connecting your account" />
      <Suspense fallback={<LoadingState rows={3} />}><Finish /></Suspense>
    </>
  );
}
