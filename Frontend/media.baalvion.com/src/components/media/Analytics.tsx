'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const ID = process.env.NEXT_PUBLIC_GA_ID;
const CHOICE = 'bm-analytics';
// Account pages are never measured: their addresses can carry sign-in and reset tokens.
const PRIVATE = ['/auth', '/account', '/studio', '/brand-hub', '/help-desk', '/my-data', '/reset-password', '/verify-email'];

declare global {
  interface Window {
    dataLayer?: unknown[];
    [key: `ga-disable-${string}`]: boolean;
  }
}

function gtag(..._args: unknown[]) {
  // gtag.js reads the arguments object itself, not a copy in an array.
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer!.push(arguments);
}

export function Analytics() {
  const pathname = usePathname();
  const [choice, setChoice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const hidden = PRIVATE.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  useEffect(() => {
    setChoice(localStorage.getItem(CHOICE));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ID) return;
    window[`ga-disable-${ID}`] = hidden || choice !== 'yes';
    if (hidden || choice !== 'yes') return;
    if (!window.dataLayer) {
      window.dataLayer = [];
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`;
      document.head.appendChild(script);
      gtag('js', new Date());
      gtag('config', ID, { send_page_view: false });
    }
    gtag('event', 'page_view', { page_location: window.location.origin + pathname, page_title: document.title });
  }, [pathname, choice, hidden]);

  if (!ID || !ready || choice || hidden) return null;

  const decide = (value: 'yes' | 'no') => {
    localStorage.setItem(CHOICE, value);
    setChoice(value);
  };

  return (
    <section aria-label="Analytics choice" className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-2xl rounded-2xl bg-white p-5 text-sm text-slate-900 shadow-2xl">
      <p>
        May we use Google Analytics to count visits to our public pages? Nothing is loaded unless you agree.{' '}
        <Link href="/legal/cookies" className="underline">Cookie policy</Link>
      </p>
      <div className="mt-3 flex gap-3 font-semibold">
        <button type="button" onClick={() => decide('yes')} className="rounded-xl border border-slate-900 px-5 py-2">Allow</button>
        <button type="button" onClick={() => decide('no')} className="rounded-xl border border-slate-900 px-5 py-2">Do not allow</button>
      </div>
    </section>
  );
}
