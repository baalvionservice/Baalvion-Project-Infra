'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

export interface Tab {
  key: string;
  label: string;
  count?: number;
}

/** The open tab lives in the address, so reload and the back button keep your place. */
export function useTab(fallback: string) {
  const [tab, setTab] = useState(fallback);
  useEffect(() => {
    const read = () => setTab(window.location.hash.slice(1) || fallback);
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [fallback]);
  const open = useCallback((key: string) => {
    window.location.hash = key;
    setTab(key);
  }, []);
  return [tab, open] as const;
}

const LINKS = [
  ['/help-desk', 'Support'],
  ['/my-data', 'Your data'],
  ['/account', 'Switch dashboard'],
];

interface Props {
  title: string;
  intro?: ReactNode;
  tabs?: Tab[];
  tab?: string;
  onTab?: (key: string) => void;
  message?: string;
  children: ReactNode;
}

export function DashboardShell({ title, intro, tabs, tab, onTab, message, children }: Props) {
  return (
    <main id="main-content" className="min-h-[75vh] bg-white pb-20 text-slate-900">
      <header className="bg-[#6c3ae8] px-4 py-10 text-white md:py-14">
        <div className="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="break-words text-4xl font-extrabold tracking-tight md:text-6xl">{title}</h1>
            {intro && <p className="mt-3 max-w-2xl text-white/85">{intro}</p>}
          </div>
          <nav aria-label="Account" className="flex flex-wrap gap-4 text-sm font-semibold">
            {LINKS.map(([href, label]) => (
              <Link key={href} href={href} className="underline underline-offset-4">{label}</Link>
            ))}
          </nav>
        </div>
      </header>
      {tabs && (
        <div className="border-b border-slate-200">
          <div role="tablist" className="mx-auto flex max-w-5xl gap-6 overflow-x-auto px-4">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => onTab?.(t.key)}
                className={`whitespace-nowrap border-b-[3px] py-4 text-sm font-bold ${tab === t.key ? 'border-primary text-slate-950' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
              >
                {t.label}
                {t.count ? <span className="ml-1.5 rounded-full bg-orange-500 px-1.5 py-0.5 text-[11px] text-slate-950">{t.count}</span> : null}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mx-auto max-w-5xl space-y-10 px-4 pt-8">
        <p role="status" className="rounded-lg bg-violet-100 px-4 py-3 font-semibold text-violet-950 empty:hidden">{message}</p>
        {children}
      </div>
    </main>
  );
}

export function SignInPrompt({ to, why }: { to: string; why: string }) {
  return (
    <p>
      <Link href={`/auth/login?redirect=${to}`} className="font-bold text-primary underline">Sign in</Link> {why}
    </p>
  );
}
