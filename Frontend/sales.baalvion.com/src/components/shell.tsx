'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { PRODUCT } from '@/lib/text';
import { useWorkspace } from '@/lib/workspace';

export function Shell({ children }: { children: React.ReactNode }) {
  const { workspace, path, canManage } = useWorkspace();
  const { email, signOut } = useAuth();
  const current = usePathname();

  const links = [
    { href: path, label: 'Today' },
    { href: `${path}/leads`, label: 'Leads' },
    { href: `${path}/calls`, label: 'Call desk' },
    { href: `${path}/records`, label: 'Call records' },
    ...(canManage ? [{ href: `${path}/agents`, label: 'Agents' }, { href: `${path}/import`, label: 'Import' }] : []),
    { href: `${path}/do-not-contact`, label: 'Do not contact' },
    ...(canManage ? [{ href: `${path}/compliance`, label: 'Compliance' }] : []),
    { href: `${path}/settings`, label: 'Settings' },
  ];
  const isHere = (href: string) => (href === path ? current === href : current.startsWith(href));

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr]">
      <div className="bg-navy text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="px-5 pb-3 pt-5">
          <Link href="/" className="font-display text-[17px] font-semibold">{PRODUCT}</Link>
          <p className="mt-3 text-[13px] leading-snug text-white/75">{workspace.name}</p>
        </div>
        <nav aria-label="Main" className="flex flex-wrap gap-1 px-2 pb-3 lg:block">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isHere(link.href) ? 'page' : undefined}
              className={cx(
                'block whitespace-nowrap border-b-2 px-3 py-2 lg:border-b-0 lg:border-l-2',
                isHere(link.href) ? 'border-bright bg-white/10 text-white' : 'border-transparent text-white/75 hover:text-white',
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="hidden border-t border-white/15 px-5 py-4 text-[13px] lg:mt-auto lg:block">
          <p className="truncate text-white/75">{email}</p>
          <p className="mt-2 flex gap-4">
            <Link href="/?choose=1" className="underline underline-offset-4">Switch account</Link>
            <button type="button" onClick={() => void signOut()} className="underline underline-offset-4">Sign out</button>
          </p>
        </div>
      </div>
      <div className="min-w-0">
        {workspace.isDemo && (
          <p className="border-b border-warn/30 bg-[#fff6e5] px-5 py-2 text-[13px] text-warn">
            Demo account. Every contact here is invented and nobody is ever contacted.
          </p>
        )}
        <main className="mx-auto max-w-6xl px-5 py-7 sm:px-8">{children}</main>
        <p className="px-5 pb-6 text-[13px] lg:hidden">
          <button type="button" onClick={() => void signOut()} className="link">Sign out</button>
        </p>
      </div>
    </div>
  );
}
