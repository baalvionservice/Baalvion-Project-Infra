'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Coins, LogOut, Menu, Shield, X } from 'lucide-react';
import { useIdentity } from '@/lib/auth/identity';
import { TOOLS } from '@/content/tools';
import { ButtonLink, cn } from '@/components/ui';
import { CategoryArt } from '@/components/art/category-art';
import { DEVELOPER_API_OPEN } from '@/lib/flags';
import { Logo } from './logo';
import { ThemeToggle } from './theme-toggle';

const NAV = [
  { href: '/models', label: 'Models' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/developers', label: 'Developers' },
  { href: '/docs', label: 'Docs' },
  { href: '/enterprise', label: 'Enterprise' },
].filter((n) => DEVELOPER_API_OPEN || (n.href !== '/developers' && n.href !== '/docs'));

const ART: Record<string, 'image' | 'video' | 'audio' | '3d'> = {
  'ai-image-generator': 'image', 'ai-video-generator': 'video', 'ai-voice-generator': 'audio', 'ai-audio-generator': 'audio',
  'ai-music-generator': 'audio', 'ai-3d-generator': '3d', 'ai-product-photography': 'image',
};

function UserMenu() {
  const { me, email, signOut } = useIdentity();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className="focus-ring grid h-9 w-9 place-items-center rounded-[3px] bg-foreground text-sm font-semibold text-ground" aria-label="Account menu" aria-expanded={open}>
        {(email ?? '?').slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-64 animate-rise border border-foreground bg-surface p-1.5 shadow-pop">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-medium">{email}</p>
            <p className="eyebrow mt-1">{me?.subscription.planName ?? 'Free'} plan</p>
          </div>
          <div className="rule my-1" />
          {[['/dashboard', 'Dashboard'], ['/dashboard/library', 'Content library'], ['/dashboard/social', 'Posts'], ['/dashboard/workflows', 'Workflows'], ['/dashboard/team', 'Team'], ['/dashboard/billing', 'Billing'], ['/dashboard/settings', 'Settings']].map(([href, label]) => (
            <Link key={href} href={href!} onClick={() => setOpen(false)} className="focus-ring block rounded-[2px] px-3 py-2 text-sm hover:bg-surface-2">{label}</Link>
          ))}
          {me?.roles?.length ? <Link href="/admin" onClick={() => setOpen(false)} className="focus-ring flex items-center gap-2 rounded-[2px] px-3 py-2 text-sm hover:bg-surface-2"><Shield className="h-3.5 w-3.5" /> Admin console</Link> : null}
          <div className="rule my-1" />
          <button type="button" onClick={() => { setOpen(false); void signOut(); }} className="focus-ring flex w-full items-center gap-2 rounded-[2px] px-3 py-2 text-left text-sm hover:bg-surface-2"><LogOut className="h-3.5 w-3.5" /> Sign out</button>
        </div>
      )}
    </div>
  );
}

export function Header() {
  const pathname = usePathname();
  const { status, me } = useIdentity();
  const [mobile, setMobile] = useState(false);
  const [products, setProducts] = useState(false);
  useEffect(() => { setMobile(false); setProducts(false); }, [pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-foreground/15 bg-ground/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-site items-center gap-8 px-5 sm:px-8 lg:px-12">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          <div className="relative" onMouseLeave={() => setProducts(false)}>
            <button type="button" onClick={() => setProducts((t) => !t)} onMouseEnter={() => setProducts(true)} aria-expanded={products}
              className={cn('focus-ring flex items-center gap-1 rounded-[3px] px-3 py-2 text-[0.92rem] font-medium', products ? 'bg-surface-2' : 'hover:bg-surface-2')}>
              Products <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', products && 'rotate-180')} />
            </button>
            {products && (
              <div className="absolute left-0 top-full pt-2">
                <div className="grid w-[46rem] grid-cols-[1fr_15rem] border border-foreground bg-surface shadow-pop">
                  <div className="grid grid-cols-2 gap-px bg-line p-px">
                    {TOOLS.map((t) => (
                      <Link key={t.slug} href={`/${t.slug}`} className="focus-ring group flex gap-3 bg-surface p-3 hover:bg-surface-2">
                        <CategoryArt kind={ART[t.slug] ?? 'image'} seed={t.slug} className="h-12 w-16 shrink-0" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-sm font-semibold">{t.title}{!t.available && <span className="eyebrow !text-[0.6rem]">Soon</span>}</span>
                          <span className="mt-0.5 line-clamp-2 text-xs text-muted">{t.h1}</span>
                        </span>
                      </Link>
                    ))}
                  </div>
                  <div className="flex flex-col justify-between bg-foreground p-5 text-ground">
                    <div>
                      <p className="eyebrow !text-ground/60">Creative Studio</p>
                      <p className="mt-2 font-display text-2xl font-semibold leading-tight tracking-[-0.04em]">Every medium, one workspace.</p>
                    </div>
                    <Link href="/create" className="focus-ring mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">Open the studio <ArrowUpRight className="h-4 w-4" /></Link>
                  </div>
                </div>
              </div>
            )}
          </div>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cn('focus-ring rounded-[3px] px-3 py-2 text-[0.92rem] font-medium hover:bg-surface-2', pathname.startsWith(n.href) && 'bg-surface-2')}>{n.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {status === 'signed-in' ? (
            <>
              <Link href="/dashboard/credits" className="focus-ring hidden h-9 items-center gap-1.5 rounded-[3px] border border-line-strong px-3 text-sm font-medium tabular-nums sm:flex" title="Available credits">
                <Coins className="h-3.5 w-3.5 text-accent" /> {me ? me.credits.available.toLocaleString('en-IN') : '…'}
              </Link>
              <ButtonLink href="/create" size="sm" variant="signal" className="hidden h-9 sm:inline-flex">Create</ButtonLink>
              <UserMenu />
            </>
          ) : status === 'signed-out' ? (
            <>
              <ButtonLink href="/login" size="sm" variant="secondary" className="hidden h-9 sm:inline-flex">Log in</ButtonLink>
              <ButtonLink href="/register" size="sm" className="h-9">Get started</ButtonLink>
            </>
          ) : <div className="h-9 w-40" />}
          <button type="button" onClick={() => setMobile((m) => !m)} className="focus-ring grid h-9 w-9 place-items-center rounded-[3px] lg:hidden" aria-label="Menu" aria-expanded={mobile}>
            {mobile ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {mobile && (
        <nav className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-foreground/15 bg-ground px-5 pb-8 pt-4 lg:hidden" aria-label="Mobile">
          <p className="eyebrow mb-2">Products</p>
          <div className="grid grid-cols-2 gap-px border border-line bg-line">
            {TOOLS.map((t) => <Link key={t.slug} href={`/${t.slug}`} className="bg-ground px-3 py-3 text-sm font-medium">{t.nav}</Link>)}
          </div>
          <div className="mt-4 divide-y divide-line border-y border-line">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="block py-3 font-display text-xl font-semibold tracking-tight">{n.label}</Link>)}
            {status === 'signed-in' ? <Link href="/dashboard" className="block py-3 font-display text-xl font-semibold tracking-tight">Dashboard</Link> : <Link href="/login" className="block py-3 font-display text-xl font-semibold tracking-tight">Log in</Link>}
          </div>
        </nav>
      )}
    </header>
  );
}
