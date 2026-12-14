import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { SignOutButton } from './_components/sign-out-button';

export const metadata: Metadata = {
  title: 'Account type not available yet',
  robots: { index: false, follow: false },
};

export default function AccountUnavailablePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-6">
      <div className="max-w-md space-y-6 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          This account type is not available yet
        </h1>
        <p className="text-muted-foreground">
          You are signed in, but the workspace for your kind of account is not open on Baalvion Trade.
          If you expected to use it, or your account type looks wrong, contact us.
        </p>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild className="min-h-11">
            <Link href="/contact">Contact us</Link>
          </Button>
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}
