"use client"

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { AdminNavbar } from '@/components/admin/admin-navbar';
import { SeoBreadcrumbs } from '@/components/seo-breadcrumbs';

/**
 * The frame for the signed-in dashboards that have their own side menu (teacher, seller).
 * On a laptop or larger the menu is always there; on a phone or tablet it opens from a button,
 * so the page never has to scroll sideways. The sidebar draws itself fixed at the left edge.
 */
export function DashboardShell({ sidebar, children }: { sidebar: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);

  return (
    <div className="min-h-screen bg-[#050508] flex overflow-x-hidden">
      <div className="hidden lg:block w-72 shrink-0">{sidebar}</div>
      {open && (
        <>
          <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} />
          <div className="fixed inset-y-0 left-0 z-[101] w-72 lg:hidden">
            {sidebar}
            <button onClick={() => setOpen(false)} aria-label="Close the menu" className="absolute right-3 top-10 z-[102] flex h-11 w-11 items-center justify-center text-gray-400 hover:text-white"><X className="h-6 w-6" /></button>
          </div>
        </>
      )}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <AdminNavbar />
        <button onClick={() => setOpen(true)} aria-label="Open the menu" aria-expanded={open} className="lg:hidden fixed left-3 top-[2.25rem] z-[70] flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-gray-300 hover:text-white"><Menu className="h-6 w-6" /></button>
        <main className="flex-1 pt-24 px-4 sm:px-6 lg:px-8 overflow-x-hidden">
          <SeoBreadcrumbs flow />
          {children}
        </main>
      </div>
    </div>
  );
}
