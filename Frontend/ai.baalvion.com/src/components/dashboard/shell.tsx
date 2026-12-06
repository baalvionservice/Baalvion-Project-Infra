'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Bell, Code2, Coins, CreditCard, FolderOpen, Heart, History, LayoutDashboard, LifeBuoy, Settings, Sparkles, Users, Images, Palette, Megaphone, CalendarDays, AtSign, Workflow, ChevronDown, PenLine, LineChart } from 'lucide-react';
import { useIdentity } from '@/lib/auth/identity';
import { InviteReminder } from '@/components/team/invite-reminder';
import { Button, ErrorState, LoadingState, cn } from '@/components/ui';
import { DEVELOPER_API_OPEN } from '@/lib/flags';

interface NavItem { href: string; label: string; icon: typeof Bell; group?: string }

const NAV: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/create', label: 'Create', icon: Sparkles, group: 'Create' },
  { href: '/dashboard/write', label: 'Writing', icon: PenLine },
  { href: '/dashboard/workflows', label: 'Workflows', icon: Workflow },
  { href: '/dashboard/history', label: 'History & downloads', icon: History },
  { href: '/dashboard/projects', label: 'Projects', icon: FolderOpen },
  { href: '/dashboard/favorites', label: 'Favourites', icon: Heart },
  { href: '/dashboard/library', label: 'Content library', icon: Images, group: 'Publish' },
  { href: '/dashboard/social', label: 'Posts', icon: Megaphone },
  { href: '/dashboard/social/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/dashboard/social/analytics', label: 'Analytics', icon: LineChart },
  { href: '/dashboard/social/accounts', label: 'Accounts & queues', icon: AtSign },
  { href: '/dashboard/brands', label: 'Brands', icon: Palette, group: 'Business' },
  { href: '/dashboard/team', label: 'Team', icon: Users },
  { href: '/dashboard/credits', label: 'Credits', icon: Coins, group: 'Account' },
  { href: '/dashboard/billing', label: 'Plan & billing', icon: CreditCard },
  { href: '/dashboard/developer', label: 'Developer API', icon: Code2 },
  { href: '/dashboard/notifications', label: 'Notifications', icon: Bell },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
  { href: '/dashboard/support', label: 'Support', icon: LifeBuoy },
].filter((n) => DEVELOPER_API_OPEN || n.href !== '/dashboard/developer');

export function DashboardShell({ children, nav = NAV, guard = 'user' }: { children: React.ReactNode; nav?: NavItem[]; guard?: 'user' | 'staff' }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, me, accountError, refresh } = useIdentity();

  useEffect(() => {
    if (status === 'signed-out') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  // The most specific entry that covers this path.
  const matches = (href: string) => href === pathname || (href !== '/dashboard' && href !== '/admin' && pathname.startsWith(`${href}/`));
  const current = nav.filter((n) => matches(n.href)).sort((a, b) => b.href.length - a.href.length)[0];

  if (status !== 'signed-in') return <div className="mx-auto max-w-site p-8"><LoadingState rows={4} /></div>;
  // Without this the page would show placeholders for ever.
  if (!me && accountError) {
    return <div className="mx-auto max-w-prose p-10"><ErrorState title="Your account could not be loaded" message={accountError} action={<Button size="sm" onClick={() => void refresh(true)}>Try again</Button>} /></div>;
  }
  if (guard === 'staff' && me && !me.roles.length) {
    return <div className="mx-auto max-w-prose p-16 text-center"><h1 className="heading text-2xl">Staff only</h1><p className="mt-2 text-muted">Your account does not have access to the admin console.</p></div>;
  }

  return (
    <div className="mx-auto grid max-w-site grid-cols-1 gap-8 px-5 py-8 sm:px-8 lg:px-12 lg:grid-cols-[14rem_1fr]">
      {/* Phones: one button that opens the grouped list. Twenty links in a sideways strip hid most of them. */}
      <details key={pathname} className="card lg:hidden">
        <summary className="focus-ring flex cursor-pointer items-center justify-between px-4 py-3 text-sm font-medium">
          <span><span className="text-muted">Menu · </span>{current?.label ?? 'Dashboard'}</span>
          <ChevronDown className="h-4 w-4" aria-hidden />
        </summary>
        <nav aria-label="Dashboard menu" className="grid grid-cols-2 gap-1 border-t border-line p-2">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n === current ? 'page' : undefined} className={cn('focus-ring flex items-center gap-2 px-3 py-2.5 text-sm', n === current ? 'bg-surface-2 text-foreground' : 'text-muted')}>
              <n.icon className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{n.label}</span>
            </Link>
          ))}
        </nav>
      </details>
      <nav aria-label="Dashboard" className="hidden lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto">
        <ul className="flex flex-col gap-1">
          {nav.map((n) => {
            const active = n === current;
            return (
              <li key={n.href}>
                {n.group && <p className="eyebrow px-3 pb-1 pt-4">{n.group}</p>}
                <Link href={n.href} className={cn('focus-ring flex items-center gap-2.5 whitespace-nowrap rounded-[3px] px-3 py-2 text-sm', active ? 'bg-surface-2 text-foreground' : 'text-muted hover:text-foreground')}>
                  <n.icon className="h-4 w-4" aria-hidden /> {n.label}
                  {n.href === '/dashboard/notifications' && me?.unreadNotifications ? <span className="ml-auto rounded-full bg-accent px-1.5 text-[0.65rem] font-semibold text-on-accent">{me.unreadNotifications}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="min-w-0 space-y-4">
        {guard === 'user' && pathname === '/dashboard' && <InviteReminder />}
        <div>{children}</div>
      </div>
    </div>
  );
}
