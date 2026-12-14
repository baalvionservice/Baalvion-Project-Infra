'use client';

import { useRouter } from 'next/navigation';
import { useAppState } from '@/app/(dashboard)/_components/app-state';
import { Button } from '@/components/ui/button';
import { PATHS } from '@/lib/paths';

export function SignOutButton() {
  const { logout } = useAppState();
  const router = useRouter();

  const signOut = async () => {
    await logout();
    router.replace(PATHS.LOGIN);
  };

  return (
    <Button variant="outline" className="min-h-11" onClick={signOut}>
      Sign out
    </Button>
  );
}
