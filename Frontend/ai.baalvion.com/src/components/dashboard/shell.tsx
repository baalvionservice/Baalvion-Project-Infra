'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Bell, Code2, Coins, CreditCard, FolderOpen, Heart, History, LayoutDashboard, LifeBuoy, Settings, Sparkles, Users, Images, Palette, Megaphone, CalendarDays, AtSign, Workflow } from 'lucide-react';
import { useIdentity } from '@/lib/auth/identity';
import { LoadingState, cn } from '@/components/ui';

interface NavItem { href: string; label: string; icon: typeof Bell; group?: string }

const NAV: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/create', label: 'Create', icon: Sparkles, group: 'Create' },
  { href: '/dashboard/workflows', label: 'Workflows', icon: Workflow },
  { href: '/dashboard/history', label: 'History & downloads', icon: History },
  { href: '/dashboard/projects', label: 'Projects', icon: FolderOpen },
  { href: '/dashboard/favorites', label: 'Favourites', icon: Heart },
  { href: '/dashboard/library', label: 'Content library', icon: Images, group: 'Publish' },
  { href: '/dashboard/social', label: 'Posts', icon: Megaphone },
  { href: '/dashboard/social/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/dashboard/social/accounts', label: 'Accounts & queues', icon: AtSign },
  { href: '/dashboard/brands', label: 'Brands', icon: Palette, group: 'Business' },
  { href: '/dashboard/team', label: 'Team', icon: Users },
  { href: '/dashboard/credits', label: 'Credits', icon: Coins, group: 'Account' },
  { href: '/dashboard/billing', label: 'Plan & billing', icon: CreditCard },
  { href: '/dashboard/developer', label: 'Developer API', icon: Code2 },
  { href: '/dashboard/notifications', label: 'Notifications', icon: Bell },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
  { href: '/dashboard/support', label: 'Support', icon: LifeBuoy },
];

export function DashboardShell({ children, nav = NAV, guard = 'user' }: { children: React.ReactNode; nav?: NavItem[]; guard?: 'user' | 'staff' }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, me } = useIdentity();

  useEffect(() => {
    if (status === 'signed-out') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  if (status !== 'signed-in') return <div className="mx-auto max-w-site p-8"><LoadingState rows={4} /></div>;
  if (guard === 'staff' && me && !me.roles.length) {
    return <div className="mx-auto max-w-prose p-16 text-center"><h1 className="heading text-2xl">Staff only</h1><p className="mt-2 text-muted">Your account does not have access to the admin console.</p></div>;
  }

  return (
    <div className="mx-auto grid max-w-site grid-cols-1 gap-8 px-5 py-8 sm:px-8 lg:px-12 lg:grid-cols-[14rem_1fr]">
      <nav aria-label="Dashboard" className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto">
        <ul className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
          {nav.map((n) => {
            const matches = (href: string) => href === pathname || (href !== '/dashboard' && href !== '/admin' && pathname.startsWith(`${href}/`));
            const active = matches(n.href) && !nav.some((other) => other.href.length > n.href.length && matches(other.href));
            return (
              <li key={n.href}>
                {n.group && <p className="eyebrow hidden px-3 pb-1 pt-4 lg:block">{n.group}</p>}
                <Link href={n.href} className={cn('focus-ring flex items-center gap-2.5 whitespace-nowrap rounded-[3px] px-3 py-2 text-sm', active ? 'bg-surface-2 text-foreground' : 'text-muted hover:text-foreground')}>
                  <n.icon className="h-4 w-4" aria-hidden /> {n.label}
                  {n.href === '/dashboard/notifications' && me?.unreadNotifications ? <span className="ml-auto rounded-full bg-accent px-1.5 text-[0.65rem] font-semibold text-on-accent">{me.unreadNotifications}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
