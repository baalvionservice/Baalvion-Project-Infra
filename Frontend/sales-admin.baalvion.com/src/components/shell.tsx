'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { SignedIn } from '@/components/gate';
import { Button, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { DeskProvider, useDesk } from '@/lib/desk';
import { itemFor, SECTIONS, sectionFor, type Item } from '@/lib/nav';
import { PRODUCT } from '@/lib/text';

function Brand() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-3 lg:w-[290px]">
      <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-md bg-accent font-display text-[19px] text-[#04120b]">B</span>
      <span className="leading-tight">
        <span className="block font-display text-[18px] text-ink">{PRODUCT}</span>
        <span className="block text-[10.5px] font-semibold uppercase tracking-[0.22em] text-accent">Office</span>
      </span>
    </Link>
  );
}

function Header() {
  const router = useRouter();
  const { email, signOut } = useAuth();

  function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const wanted = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    router.push(wanted ? `/businesses?q=${encodeURIComponent(wanted)}` : '/businesses');
  }

  return (
    <header className="fixed inset-x-0 top-0 z-20 flex h-[68px] items-center gap-5 border-b border-line bg-surface px-4 sm:px-6">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-accent" />
      <Brand />
      <form role="search" onSubmit={search} className="hidden max-w-md flex-1 md:block">
        <input name="q" type="search" aria-label="Find a business" placeholder="Find a business" className="control min-h-10 bg-ground" />
      </form>
      <div className="ml-auto flex items-center gap-4">
        <span className="hidden text-right leading-tight xl:block">
          <span className="block text-[13px] font-medium text-ink">{email}</span>
          <span className="block text-[12px] text-muted">Platform owner</span>
        </span>
        <Button className="min-h-9 px-4" onClick={() => void signOut()}>Sign out</Button>
      </div>
    </header>
  );
}

function useCounts(): Record<NonNullable<Item['count']>, number> {
  const { overview, approvals } = useDesk();
  return { approvals: approvals?.length ?? 0, toCollect: overview?.outstanding.length ?? 0 };
}

function Rail({ current }: { current: string }) {
  return (
    <nav
      aria-label="Sections"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-sand sm:bottom-0 sm:right-auto sm:top-[68px] sm:w-[88px] sm:flex-col sm:border-r sm:border-t-0 sm:pt-3"
    >
      {SECTIONS.map((s) => {
        const on = s.id === current;
        return (
          <Link
            key={s.id}
            href={s.groups[0]!.items[0]!.href}
            aria-current={on ? 'true' : undefined}
            className={cx(
              'relative flex flex-1 flex-col items-center gap-1.5 py-2.5 text-center text-[11px] font-medium leading-tight sm:flex-none sm:py-3.5',
              on ? 'bg-surface text-accent' : 'text-muted hover:text-ink',
            )}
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

function Menu({ path }: { path: string }) {
  const section = sectionFor(path);
  const active = itemFor(section, path);
  const counts = useCounts();

  const link = (i: Item) => {
    const waiting = i.count ? counts[i.count] : 0;
    return (
      <li key={i.href} className="shrink-0">
        <Link
          href={i.href}
          aria-current={active === i.href ? 'page' : undefined}
          className={cx(
            'flex items-center justify-between gap-3 whitespace-nowrap rounded-md px-3 py-2',
            active === i.href ? 'bg-soft font-semibold text-deep' : 'text-body hover:bg-ground',
          )}
        >
          {i.label}
          {waiting > 0 && <span className="min-w-6 rounded-full border border-warn/50 px-1.5 text-center text-[11px] font-semibold text-warn">{waiting}</span>}
        </Link>
      </li>
    );
  };

  return (
    <aside className="border-b border-line bg-surface lg:fixed lg:bottom-0 lg:left-[88px] lg:top-[68px] lg:w-[236px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <nav aria-label={section.label} className="flex gap-4 overflow-x-auto px-3 py-2 lg:block lg:py-6">
        <p className="hidden px-3 pb-3 font-display text-[22px] text-ink lg:block">{section.label}</p>
        {section.groups.map((g, i) => (
          <div key={g.title ?? i} className="shrink-0">
            {g.title && <p className="hidden px-3 pb-1.5 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted lg:block">{g.title}</p>}
            <ul className="flex gap-1 lg:block lg:space-y-0.5">{g.items.map(link)}</ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}

function Office({ children }: { children: React.ReactNode }) {
  const { isOperator, signOut } = useAuth();
  const path = usePathname();

  if (!isOperator) {
    return (
      <main className="mx-auto max-w-lg space-y-5 px-5 py-24">
        <Notice>This office is for Baalvion platform staff. Your account does not have that access.</Notice>
        <Button onClick={() => void signOut()}>Sign out</Button>
      </main>
    );
  }

  return (
    <DeskProvider path={path}>
      <Header />
      <Rail current={sectionFor(path).id} />
      <div className="pb-24 pt-[68px] sm:pb-0 sm:pl-[88px]">
        <Menu path={path} />
        <main className="px-4 py-8 sm:px-8 lg:ml-[236px] lg:px-10">
          <div className="mx-auto max-w-[1180px]">{children}</div>
        </main>
      </div>
    </DeskProvider>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SignedIn>
      <Office>{children}</Office>
    </SignedIn>
  );
}
