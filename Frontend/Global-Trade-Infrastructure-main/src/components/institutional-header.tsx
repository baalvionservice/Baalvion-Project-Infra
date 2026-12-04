'use client';

import Link from 'next/link';
import { BaalvionLogo } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { ChevronDown, Menu } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { PATHS } from '@/lib/paths';

/**
 * @file institutional-header.tsx
 * @description Public site navigation: product, audiences, free trade data,
 * pricing, FAQ and about.
 */
const navLinks = [
  { href: PATHS.PLATFORM, label: 'Product' },
  {
    label: "Who it's for",
    subLinks: [
      { href: PATHS.EXPORTERS, label: 'Exporters and importers' },
      { href: PATHS.CUSTOMS_BROKERS, label: 'Customs brokers' },
      { href: PATHS.DEVELOPERS, label: 'Developers (API)' },
    ]
  },
  {
    label: 'Free trade data',
    subLinks: [
      { href: PATHS.COUNTRIES, label: 'Countries' },
      { href: PATHS.PORTS, label: 'Ports' },
      { href: PATHS.TARIFFS, label: 'Tariffs' },
      { href: PATHS.FTA, label: 'Trade agreements' },
      { href: PATHS.AUTHORITIES, label: 'Customs authorities' },
      { href: PATHS.COMPARE, label: 'Compare countries' },
    ]
  },
  { href: PATHS.PRICING, label: 'Pricing' },
  { href: PATHS.FAQ, label: 'FAQ' },
  { href: PATHS.ABOUT, label: 'About' },
];

export function InstitutionalHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/5 bg-slate-950 bg-opacity-95 backdrop-blur-xl">
      <div className="container flex h-20 max-w-screen-2xl items-center justify-between mx-auto px-4 sm:px-6 md:px-12">
        <Link href={PATHS.HOME || '/'} className="flex min-w-0 items-center gap-2 sm:gap-4 group">
          <div className="shrink-0 p-1.5 bg-primary/5 border border-primary/20 transition-all group-hover:border-primary/50">
             <BaalvionLogo className="h-8 w-8 text-primary" />
          </div>
          <span className="whitespace-nowrap font-black text-lg sm:text-2xl uppercase tracking-tighter text-white">Baalvion <span className="text-primary">Trade</span></span>
        </Link>
        
        <nav className="hidden md:flex items-center gap-2 text-xs font-black uppercase tracking-[0.12em] text-slate-400">
          {navLinks.map((link) =>
            link.subLinks ? (
              <DropdownMenu key={link.label}>
                <DropdownMenuTrigger className="group inline-flex h-10 w-max items-center justify-center px-4 transition-colors hover:text-primary focus:outline-none">
                    {link.label}
                    <ChevronDown className="ml-2 h-3 w-3 transition-transform duration-200 group-data-[state=open]:rotate-180 opacity-40" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="rounded-none border-2 border-white/5 bg-slate-900 text-slate-100 shadow-3xl p-2 min-w-[240px]">
                  {link.subLinks.map((subLink) => (
                    <DropdownMenuItem key={subLink.label} asChild className="rounded-none px-4 py-3 font-bold text-xs uppercase tracking-wide focus:bg-primary/20">
                      <Link href={subLink.href || '#'}>{subLink.label}</Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button key={link.label} variant="ghost" asChild className="font-black text-slate-400 hover:text-primary hover:bg-transparent px-4 transition-all">
                <Link href={link.href || '#'}>
                  {link.label}
                </Link>
              </Button>
            )
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-3 sm:gap-6">
          <Link href={PATHS.LOGIN} className="hidden min-[420px]:inline text-xs font-black uppercase tracking-[0.1em] text-slate-300 hover:text-primary transition-colors">
            Sign in
          </Link>
          <Button size="lg" className="hidden min-[420px]:inline-flex font-black h-10 px-4 sm:h-11 sm:px-6 md:h-12 md:px-8 bg-white text-slate-950 rounded-none shadow-2xl hover:bg-slate-200" asChild>
            <Link href={PATHS.GET_STARTED}>Get started</Link>
          </Button>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden rounded-none border border-white/10 h-11 w-11" aria-label="Open navigation menu">
                <Menu className="h-6 w-6 text-white" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="p-0 border-l border-white/10 bg-slate-950 overflow-hidden">
              <div className="h-20 flex items-center px-10 border-b border-white/5">
                 <span className="font-black text-xl uppercase tracking-tighter text-white">Menu</span>
              </div>
              <div className="flex flex-col gap-0 p-4">
                {navLinks.map((link) =>
                  link.subLinks ? (
                     <Collapsible key={link.label} className="w-full">
                        <CollapsibleTrigger className="group flex w-full items-center justify-between py-6 px-6 font-black uppercase tracking-widest text-sm hover:bg-white/5 text-slate-400">
                            {link.label}
                            <ChevronDown className="h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180 opacity-40" />
                        </CollapsibleTrigger>
                        <CollapsibleContent className="overflow-hidden space-y-1 pb-4">
                          {link.subLinks.map((subLink) => (
                            <Link key={subLink.label} href={subLink.href || '#'} className="flex h-12 items-center pl-12 pr-6 font-bold text-[11px] uppercase tracking-tight text-slate-500 hover:text-primary hover:bg-white/5">
                              {subLink.label}
                            </Link>
                          ))}
                        </CollapsibleContent>
                      </Collapsible>
                  ) : (
                    <Link
                      key={link.label}
                      href={link.href || '#'}
                      className="py-6 px-6 font-black uppercase tracking-widest text-sm hover:bg-white/5 text-slate-400 block"
                    >
                      {link.label}
                    </Link>
                  )
                )}
                <div className="flex flex-col gap-4 mt-12 border-t border-white/5 pt-12 px-6">
                   <Button size="lg" className="h-16 font-black uppercase tracking-widest text-xs rounded-none bg-white text-slate-950" asChild>
                     <Link href={PATHS.GET_STARTED}>Get started</Link>
                   </Button>
                   <Button size="lg" variant="outline" className="h-16 border-white/10 font-black uppercase tracking-widest text-xs rounded-none text-white" asChild>
                     <Link href={PATHS.LOGIN}>Sign in</Link>
                   </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
