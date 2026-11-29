'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Coins, LogOut, Menu, Shield, Sparkles, X } from 'lucide-react';
import { useIdentity } from '@/lib/auth/identity';
import { TOOLS } from '@/content/tools';
import { ButtonLink, cn } from '@/components/ui';
import { Logo } from './logo';
import { ThemeToggle } from './theme-toggle';

const NAV = [
  { href: '/models', label: 'Models' },
  { href: '/templates', label: 'Templates' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/developers', label: 'Developers' },
  { href: '/enterprise', label: 'Enterprise' },
];

function UserMenu() {
  const { me, email, signOut } = useIdentity();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const staff = me?.roles?.length;
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className="focus-ring grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-accent to-iris text-sm font-semibold text-on-accent" aria-label="Account menu" aria-expanded={open}>
        {(email ?? '?').slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-64 animate-rise rounded-card border border-line bg-surface p-1.5 shadow-xl">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-medium">{email}</p>
            <p className="text-xs text-muted">{me?.subscription.planName ?? 'Free'} plan</p>
          </div>
          <div className="my-1 h-px bg-line" />
          {[['/dashboard', 'Dashboard'], ['/dashboard/history', 'History'], ['/dashboard/projects', 'Projects'], ['/dashboard/billing', 'Billing'], ['/dashboard/settings', 'Settings']].map(([href, label]) => (
            <Link key={href} href={href!} onClick={() => setOpen(false)} className="focus-ring block rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-foreground">{label}</Link>
          ))}
          {staff ? (
            <Link href="/admin" onClick={() => setOpen(false)} className="focus-ring flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-foreground"><Shield className="h-3.5 w-3.5" /> Admin console</Link>
          ) : null}
          <div className="my-1 h-px bg-line" />
          <button type="button" onClick={() => { setOpen(false); void signOut(); }} className="focus-ring flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-surface-2 hover:text-foreground"><LogOut className="h-3.5 w-3.5" /> Sign out</button>
        </div>
      )}
    </div>
  );
}

export function Header() {
  const pathname = usePathname();
  const { status, me } = useIdentity();
  const [mobile, setMobile] = useState(false);
  const [tools, setTools] = useState(false);
  useEffect(() => { setMobile(false); setTools(false); }, [pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-ground/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-site items-center gap-6 px-5 sm:px-8">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          <div className="relative" onMouseLeave={() => setTools(false)}>
            <button type="button" onClick={() => setTools((t) => !t)} onMouseEnter={() => setTools(true)} className="focus-ring flex items-center gap-1 rounded-full px-3 py-2 text-sm text-muted hover:text-foreground" aria-expanded={tools}>
              Create <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {tools && (
              <div className="absolute left-0 top-full w-[34rem] pt-2">
                <div className="grid grid-cols-2 gap-1 rounded-card border border-line bg-surface p-2 shadow-2xl">
                  {TOOLS.map((t) => (
                    <Link key={t.slug} href={`/${t.slug}`} className="focus-ring rounded-xl p-3 hover:bg-surface-2">
                      <p className="flex items-center gap-2 text-sm font-medium">{t.title}{!t.available && <span className="rounded-full bg-surface-2 px-2 text-[0.65rem] text-muted">Soon</span>}</p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted">{t.h1}</p>
                    </Link>
                  ))}
                  <Link href="/create" className="focus-ring col-span-2 flex items-center gap-2 rounded-xl bg-accent-soft p-3 text-sm font-medium text-accent hover:brightness-110"><Sparkles className="h-4 w-4" /> Open the Creative Studio</Link>
                </div>
              </div>
            )}
          </div>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cn('focus-ring rounded-full px-3 py-2 text-sm hover:text-foreground', pathname.startsWith(n.href) ? 'text-foreground' : 'text-muted')}>{n.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {status === 'signed-in' ? (
            <>
              <Link href="/dashboard/credits" className="focus-ring hidden items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm tabular-nums sm:flex" title="Available credits">
                <Coins className="h-3.5 w-3.5 text-accent" /> {me ? me.credits.available.toLocaleString('en-IN') : '…'}
              </Link>
              <ButtonLink href="/create" size="sm" className="hidden sm:inline-flex">Create</ButtonLink>
              <UserMenu />
            </>
          ) : status === 'signed-out' ? (
            <>
              <Link href="/login" className="focus-ring hidden rounded-full px-3 py-2 text-sm text-muted hover:text-foreground sm:block">Sign in</Link>
              <ButtonLink href="/register" size="sm">Start free</ButtonLink>
            </>
          ) : <div className="h-9 w-24" />}
          <button type="button" onClick={() => setMobile((m) => !m)} className="focus-ring grid h-9 w-9 place-items-center rounded-full text-muted lg:hidden" aria-label="Menu" aria-expanded={mobile}>
            {mobile ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {mobile && (
        <nav className="border-t border-line bg-ground px-5 pb-6 pt-3 lg:hidden" aria-label="Mobile">
          <p className="eyebrow mb-2 mt-2">Create</p>
          <div className="grid grid-cols-2 gap-1">
            {TOOLS.map((t) => <Link key={t.slug} href={`/${t.slug}`} className="rounded-lg px-2 py-2 text-sm text-muted hover:text-foreground">{t.nav}</Link>)}
          </div>
          <div className="my-3 h-px bg-line" />
          {NAV.map((n) => <Link key={n.href} href={n.href} className="block rounded-lg px-2 py-2 text-sm text-muted hover:text-foreground">{n.label}</Link>)}
          {status === 'signed-out' && <Link href="/login" className="block rounded-lg px-2 py-2 text-sm text-muted hover:text-foreground">Sign in</Link>}
          {status === 'signed-in' && <Link href="/dashboard" className="block rounded-lg px-2 py-2 text-sm text-muted hover:text-foreground">Dashboard</Link>}
        </nav>
      )}
    </header>
  );
}
