'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useCallback } from 'react';
import { Loading, SignedIn } from '@/components/gate';
import { Button, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PRODUCT } from '@/lib/text';
import type { Me } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { FieldProvider, useField } from './data';
import { chases, stepOf, STEP_LABEL, type Step } from './pipeline';

const SECTIONS = [
  { id: 'today', label: 'My day', href: '/sales', icon: 'M3 11l9-7 9 7M5 10v10h14V10' },
  { id: 'businesses', label: 'Businesses', href: '/sales/businesses', icon: 'M4 20V6l8-3 8 3v14M9 20v-5h6v5M8 9h1M15 9h1' },
  { id: 'demos', label: 'Demos', href: '/sales/demos', icon: 'M8 5l11 7-11 7z' },
  { id: 'results', label: 'My results', href: '/sales/results', icon: 'M5 20v-8M12 20V5M19 20v-11' },
];

const sectionFor = (path: string) =>
  path.startsWith('/sales/businesses') ? 'businesses' : path.startsWith('/sales/demos') ? 'demos' : path.startsWith('/sales/results') ? 'results' : 'today';

interface Item {
  href: string;
  label: string;
  count?: number;
}

function useMenu(section: string): { title: string; groups: { title?: string; items: Item[] }[] } {
  const { customers } = useField();
  if (section === 'businesses') {
    const steps = Object.keys(STEP_LABEL) as Step[];
    return {
      title: 'Businesses',
      groups: [
        { title: 'My list', items: [{ href: '/sales/businesses', label: 'All my businesses', count: customers.length }, { href: '/sales/businesses/new', label: 'Add a visit' }] },
        { title: 'By stage', items: steps.map((s) => ({ href: `/sales/businesses?stage=${s}`, label: STEP_LABEL[s], count: customers.filter((c) => stepOf(c) === s).length })) },
      ],
    };
  }
  if (section === 'demos') return { title: 'Demos', groups: [{ items: [{ href: '/sales/demos', label: 'Show a business' }] }] };
  if (section === 'results') return { title: 'My results', groups: [{ items: [{ href: '/sales/results', label: 'This month' }] }] };
  return { title: 'My day', groups: [{ items: [{ href: '/sales', label: 'Today' }, { href: '/sales/follow-up', label: 'Follow up', count: chases(customers).length }] }] };
}

function Menu() {
  const path = usePathname();
  const stage = useSearchParams().get('stage');
  const menu = useMenu(sectionFor(path));
  const here = stage ? `${path}?stage=${stage}` : path;

  return (
    <aside className="border-b border-line bg-surface lg:fixed lg:bottom-0 lg:left-[88px] lg:top-[68px] lg:w-[236px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <nav aria-label={menu.title} className="flex gap-1 overflow-x-auto px-3 py-2 lg:block lg:py-6">
        <p className="hidden px-3 pb-3 font-display text-[22px] text-ink lg:block">{menu.title}</p>
        {menu.groups.map((g, i) => (
          <div key={g.title ?? i} className="shrink-0">
            {g.title && <p className="hidden px-3 pb-1.5 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted lg:block">{g.title}</p>}
            <ul className="flex gap-1 lg:block lg:space-y-0.5">
              {g.items.map((item) => (
                <li key={item.href} className="shrink-0">
                  <Link
                    href={item.href}
                    aria-current={here === item.href ? 'page' : undefined}
                    className={cx('flex items-center justify-between gap-3 whitespace-nowrap rounded-md px-3 py-2', here === item.href ? 'bg-soft font-semibold text-deep' : 'text-body hover:bg-ground')}
                  >
                    {item.label}
                    {Boolean(item.count) && <span className="min-w-6 rounded-full border border-warn/50 px-1.5 text-center text-[11px] font-semibold text-warn">{item.count}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}

function Header({ name, areas }: { name: string; areas: string }) {
  const { signOut } = useAuth();
  return (
    <header className="fixed inset-x-0 top-0 z-20 flex h-[68px] items-center gap-4 border-b border-line bg-surface px-4 sm:px-6">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-accent" />
      <Link href="/sales" className="flex shrink-0 items-center gap-3">
        <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-md bg-accent font-display text-[19px] text-[#04120b]">B</span>
        <span className="leading-tight">
          <span className="block font-display text-[18px] text-ink">{PRODUCT}</span>
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.22em] text-warn">Field</span>
        </span>
      </Link>
      <div className="ml-auto flex items-center gap-4">
        <span className="hidden text-right leading-tight lg:block">
          <span className="block text-[13px] font-medium text-ink">{name}</span>
          <span className="block text-[12px] text-muted">{areas}</span>
        </span>
        <Link href="/accounts?choose=1" className="link hidden text-[13px] sm:inline">Accounts</Link>
        <Button className="min-h-9 px-4" onClick={() => void signOut()}>Sign out</Button>
      </div>
    </header>
  );
}

function Rail() {
  const current = sectionFor(usePathname());
  return (
    <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-sand sm:right-auto sm:top-[68px] sm:w-[88px] sm:flex-col sm:border-r sm:border-t-0 sm:pt-3">
      {SECTIONS.map((s) => {
        const on = s.id === current;
        return (
          <Link
            key={s.id}
            href={s.href}
            aria-current={on ? 'true' : undefined}
            className={cx('relative flex flex-1 flex-col items-center gap-1.5 py-2.5 text-center text-[11px] font-medium leading-tight sm:flex-none sm:py-3.5', on ? 'bg-surface text-accent' : 'text-muted hover:text-ink')}
          >
            {on && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gold sm:inset-y-0 sm:left-0 sm:right-auto sm:h-auto sm:w-[3px]" />}
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[22px] w-[22px] fill-none stroke-current stroke-[1.5]" strokeLinecap="round" strokeLinejoin="round">
              <path d={s.icon} />
            </svg>
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}

function Frame({ me, children }: { me: Me; children: React.ReactNode }) {
  const path = usePathname();
  const name = me.salesperson?.name ?? 'Platform owner';
  const areas = me.salesperson?.areas.join(', ') ?? 'All areas';
  return (
    <>
      <Header name={name} areas={areas} />
      <Rail />
      <div className="pb-24 pt-[68px] sm:pb-0 sm:pl-[88px]">
        <FieldProvider me={me} path={path} fallback={(error) => <div className="px-5 py-8">{error ? <Notice tone="error">{error}</Notice> : <Loading />}</div>}>
          {() => (
            <>
              <Suspense><Menu /></Suspense>
              <main className="px-4 py-8 sm:px-8 lg:ml-[236px] lg:px-10">
                <div className="mx-auto max-w-[1080px]"><Suspense fallback={<Loading />}>{children}</Suspense></div>
              </main>
            </>
          )}
        </FieldProvider>
      </div>
    </>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const { signOut } = useAuth();
  const { data, error } = useLoad(useCallback(() => api<Me>('/me'), []));

  if (data && (data.isOperator || data.salesperson)) return <Frame me={data}>{children}</Frame>;
  return (
    <main className="mx-auto max-w-lg space-y-5 px-5 py-24">
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && <Notice>This page is for the Baalvion sales team.</Notice>}
      <Button onClick={() => void signOut()}>Sign out</Button>
    </main>
  );
}

export function FieldShell({ children }: { children: React.ReactNode }) {
  return (
    <SignedIn>
      <Gate>{children}</Gate>
    </SignedIn>
  );
}
