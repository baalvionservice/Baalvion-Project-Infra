'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { kindOf } from '@/lib/sector';
import { PRODUCT } from '@/lib/text';
import { useWorkspace } from '@/lib/workspace';

export function Shell({ children }: { children: React.ReactNode }) {
  const { workspace, path, canManage } = useWorkspace();
  const { email, signOut } = useAuth();
  const current = usePathname();

  const link = (part: string, label: string) => ({ href: part ? `${path}/${part}` : path, label });
  const kind = kindOf(workspace);
  // The pages used every day, in the order that kind of business reaches for them.
  const daily = {
    clinic: [link('', 'Today'), link('appointments', 'Appointments'), link('messages', 'Messages'), link('records', 'Calls'), link('knowledge', 'Clinic information'), link('report', 'Daily report')],
    property: [link('', 'Today'), link('buyers', 'Who to ring'), link('leads', 'Leads'), ...(canManage ? [link('campaigns', 'Campaigns')] : []), link('homes', 'Homes'), link('appointments', 'Site visits'), link('bookings', 'Bookings'), link('calls', 'Call desk'), link('messages', 'Messages'), link('records', 'Calls'), link('knowledge', 'Project information'), link('report', 'Daily report')],
    general: [link('', 'Today'), link('report', 'Daily report'), link('appointments', 'Appointments'), link('messages', 'Messages'), link('knowledge', 'Knowledge'), link('leads', 'Leads'), link('calls', 'Call desk'), link('records', 'Call records')],
  }[kind];
  const rest = [
    ...(kind === 'clinic' ? [link('leads', 'Leads'), link('calls', 'Call desk')] : []),
    ...(canManage ? [...(kind === 'property' ? [] : [link('campaigns', 'Campaigns')]), link('agents', 'Agents'), link('import', 'Import'), link('sources', 'Lead sources')] : []),
    link('do-not-contact', 'Do not contact'),
    ...(canManage ? [link('compliance', 'Compliance')] : []),
    link('settings', 'Settings'),
  ];
  const tucked = kind !== 'general';
  const links = tucked ? daily : [...daily, ...rest];
  const isHere = (href: string) => (href === path ? current === href : current.startsWith(href));

  const item = (entry: { href: string; label: string }) => (
    <Link
      key={entry.href}
      href={entry.href}
      aria-current={isHere(entry.href) ? 'page' : undefined}
      className={cx(
        'block whitespace-nowrap rounded-md border-b-2 px-3 py-2 lg:border-b-0 lg:border-l-[3px]',
        isHere(entry.href) ? 'border-gold bg-surface font-semibold text-accent' : 'border-transparent text-body hover:text-ink',
      )}
    >
      {entry.label}
    </Link>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr] print:block">
      <div className="border-line bg-sand print:hidden lg:border-r lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto">
        <div className="px-5 pb-3 pt-5">
          <Link href="/accounts" className="font-display text-[19px] text-ink">{PRODUCT}</Link>
          <p className="mt-3 text-[13px] leading-snug text-muted">{workspace.name}</p>
        </div>
        <nav aria-label="Main" className="flex flex-wrap gap-1 px-2 pb-3 lg:block">
          {links.map(item)}
          {tucked && (
            // Opens by itself when the page being read is inside it.
            <details key={String(rest.some((l) => isHere(l.href)))} open={rest.some((l) => isHere(l.href))} className="w-full lg:mt-3 lg:border-t lg:border-line lg:pt-2">
              <summary className="cursor-pointer rounded-md px-3 py-2 text-muted hover:text-ink">Set-up and more</summary>
              <div className="flex flex-wrap gap-1 lg:block">{rest.map(item)}</div>
            </details>
          )}
        </nav>
        <div className="hidden border-t border-line px-5 py-4 text-[13px] lg:mt-auto lg:block">
          <p className="truncate text-muted">{email}</p>
          <p className="mt-2 flex gap-4">
            <Link href="/accounts?choose=1" className="underline underline-offset-4">Switch account</Link>
            <button type="button" onClick={() => void signOut()} className="underline underline-offset-4">Sign out</button>
          </p>
        </div>
      </div>
      <div className="min-w-0">
        {workspace.isDemo && (
          <p className="border-b border-warn/30 bg-surface px-5 py-2 text-[13px] text-warn">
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
