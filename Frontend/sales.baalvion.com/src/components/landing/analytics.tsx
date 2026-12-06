'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';

const KEY = 'sales-analytics-choice';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function load(id: string) {
  if (document.getElementById('ga-script')) return;
  const script = Object.assign(document.createElement('script'), { id: 'ga-script', async: true, src: `https://www.googletagmanager.com/gtag/js?id=${id}` });
  document.head.appendChild(script);
  window.dataLayer = window.dataLayer ?? [];
  window.gtag = (...args: unknown[]) => { window.dataLayer?.push(args); };
  window.gtag('js', new Date());
  window.gtag('config', id, { anonymize_ip: true });
}

/**
 * Google Analytics, only when an id is set on the server and only after the visitor says yes.
 * With no id nothing is loaded and nothing is shown.
 */
export function Analytics() {
  const [id, setId] = useState<string | null>(null);
  const [choice, setChoice] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void fetch('/analytics-config').then((r) => r.json()).then((c: { id: string | null }) => {
      if (!live || !c.id) return;
      const saved = localStorage.getItem(KEY);
      setId(c.id);
      setChoice(saved);
      if (saved === 'yes') load(c.id);
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  if (!id || choice) return null;
  const decide = (answer: 'yes' | 'no') => {
    localStorage.setItem(KEY, answer);
    setChoice(answer);
    if (answer === 'yes') load(id);
  };

  return (
    <div role="region" aria-label="Visitor statistics" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-5 py-4">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[13.5px]">May we count visits to this site with Google Analytics, so we can see which pages help? Nothing is counted unless you agree. <a href="/privacy" className="link">Privacy</a></p>
        <div className="flex gap-2"><Button onClick={() => decide('no')}>No thanks</Button><Button tone="primary" onClick={() => decide('yes')}>Yes, count my visit</Button></div>
      </div>
    </div>
  );
}
