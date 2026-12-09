'use client';

import { LoadingRegion, SkeletonText } from '@baalvion/design';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth';

/** Shows its children only to a signed-in person. The service checks every request itself. */
export function SignedIn({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (status !== 'signed-out') return;
    // Once the public website is open, a visitor at the front door sees it instead of a sign-in box.
    router.replace(path === '/' && process.env.NEXT_PUBLIC_PUBLIC_SITE === 'true' ? '/welcome' : `/login?next=${encodeURIComponent(path)}`);
  }, [status, router, path]);

  if (status !== 'signed-in') {
    return (
      <LoadingRegion label="Checking your session" className="mx-auto max-w-xl px-5 py-24">
        <SkeletonText lines={4} />
      </LoadingRegion>
    );
  }
  return children;
}

export function Loading() {
  return (
    <LoadingRegion className="py-8">
      <SkeletonText lines={6} />
    </LoadingRegion>
  );
}
