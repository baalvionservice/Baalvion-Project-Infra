"use client"

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Geist } from 'next/font/google';
import { AdminSidebar } from '@/components/admin/admin-sidebar';
import { AdminTopBar, type AdminTheme } from '@/components/admin/admin-topbar';
import { AdminSearch } from '@/components/admin/admin-search';
import { AdminGate } from '@/components/admin/admin-access';
import { AdminNoticesProvider } from '@/components/admin/admin-notifications';
import { AdminSessionKeepAlive } from '@/components/admin/session-keepalive';
import './admin.css';

const geist = Geist({ subsets: ['latin'] });
const THEME_KEY = 'hr_admin_theme';
const COLLAPSED_KEY = 'hr_admin_menu_collapsed';
const remember = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* private mode */ } };

export default function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState(false);
  const [theme, setTheme] = useState<AdminTheme>('system');
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => { document.title = 'Hell Road Admin'; }, []);
  useEffect(() => { setDrawer(false) }, [pathname]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') setTheme(saved);
      setCollapsed(localStorage.getItem(COLLAPSED_KEY) === '1');
    } catch { /* private mode: keep the defaults */ }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemDark(mq.matches);
    update();
    mq.addEventListener('change', update);
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopPropagation(); setSearch((o) => !o) }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { mq.removeEventListener('change', update); window.removeEventListener('keydown', onKey, true) };
  }, []);

  const toggleMenu = () => {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setCollapsed((c) => { remember(COLLAPSED_KEY, c ? '0' : '1'); return !c });
    } else setDrawer((o) => !o);
  };

  return (
    <AdminGate>
    <AdminNoticesProvider>
    <AdminSessionKeepAlive />
    <div className={`hr-shell ${geist.className} fixed inset-0 z-[45] flex overflow-hidden`} data-theme={theme === 'system' ? (systemDark ? 'dark' : 'light') : theme}>
      <aside className={`hidden shrink-0 lg:block ${collapsed ? 'w-[60px]' : 'w-64'}`}>
        <AdminSidebar collapsed={collapsed} />
      </aside>

      {drawer && (
        <>
          <div className="fixed inset-0 z-[100] bg-black/50 lg:hidden" onClick={() => setDrawer(false)} aria-hidden="true" />
          <aside className="fixed inset-y-0 left-0 z-[101] w-64 max-w-[85vw] lg:hidden">
            <AdminSidebar />
          </aside>
        </>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopBar onToggleMenu={toggleMenu} onSearch={() => setSearch(true)} theme={theme} onTheme={(t) => { setTheme(t); remember(THEME_KEY, t) }} />
        <main className="hr-content flex-1 overflow-y-auto overflow-x-hidden">
          <div className="mx-auto max-w-screen-2xl p-3 sm:p-4 lg:p-6">{children}</div>
        </main>
      </div>
      <AdminSearch open={search} onClose={() => setSearch(false)} />
    </div>
    </AdminNoticesProvider>
    </AdminGate>
  );
}
