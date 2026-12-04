'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SignedIn } from '@/components/gate';
import { Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { PRODUCT } from '@/lib/text';

const LINKS = [
  { href: '/platform/overview', label: 'Overview' },
  { href: '/platform/plans', label: 'Plans' },
  { href: '/platform/compliance', label: 'Compliance review' },
  { href: '/platform/costs', label: 'Costs and prices' },
  { href: '/platform/team', label: 'Sales team' },
  { href: '/sales', label: 'Sales desk' },
  { href: '/?choose=1', label: 'Accounts' },
];

function Staff({ children }: { children: React.ReactNode }) {
  const { isOperator, signOut } = useAuth();
  const current = usePathname();
  if (!isOperator) {
    return <main className="mx-auto max-w-lg px-5 py-24"><Notice>This area is for Baalvion platform staff.</Notice></main>;
  }
  return (
    <div className="min-h-screen">
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 sm:px-8">
          <span className="font-display text-[17px] font-semibold">{PRODUCT} · Platform</span>
          <nav aria-label="Platform" className="flex flex-wrap gap-4">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={current === l.href ? 'page' : undefined} className={current === l.href ? 'border-b-2 border-bright' : 'text-white/75 hover:text-white'}>
                {l.label}
              </Link>
            ))}
          </nav>
          <button type="button" onClick={() => void signOut()} className="ml-auto underline underline-offset-4">Sign out</button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-7 sm:px-8">{children}</main>
    </div>
  );
}

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <SignedIn>
      <Staff>{children}</Staff>
    </SignedIn>
  );
}
