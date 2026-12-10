'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { authed } from '@/lib/auth';
import { useAuth } from './Auth';
import { isClosedPage, isWaiting, type AccessState } from '@/lib/access';
import { LocaleSwitcher, useI18n } from './I18n';
import { MenuIcon } from './Icon';
import type { Key } from '@/i18n';
import { ToolSearch } from './ToolSearch';
import { AREAS, TOOLS, groupsOf, toolFor, type Tool, type AreaId } from '@/lib/tools';

interface NavItem { href: string; label: string; icon: string }
/** Kept for anything that lists the navigation. The rail reads AREAS and TOOLS from lib/tools.ts, the one list of pages. */
export const NAV_GROUPS: { title: string | null; items: NavItem[] }[] = AREAS.map((a) => ({ title: a.label, items: TOOLS.filter((t) => t.area === a.id) }));
export const APP_NAV: NavItem[] = TOOLS;

// Translation keys by address. A page without a key here still shows, in English (area and group names are English for now).
const ITEM_KEY: Record<string, Key> = {
  '/dashboard': 'app.dashboard', '/explore': 'app.explorer', '/account': 'app.saved', '/tracking': 'app.tracking', '/gap': 'app.gap', '/compare': 'app.compare', '/seo-check': 'app.seo', '/channels': 'app.channels',
  '/workspace': 'app.workspace', '/ai': 'app.ai', '/thumbnails': 'app.thumbnails', '/clips': 'app.clips', '/protect': 'app.protect', '/business': 'app.business', '/reports': 'app.reports', '/plan': 'app.plan', '/extension': 'app.extension', '/help': 'app.help',
};

// Going back to these would only send a signed-in person forward again, which feels like a stuck button.
const NO_RETURN = ['/login', '/signup', '/welcome', '/verify-email'];

/** One step back inside the site, or to the dashboard when there is nothing of ours to go back to. */
function goBack(router: { back: () => void; push: (href: string) => void }) {
  const nav = (window as unknown as { navigation?: { currentEntry: { index: number } | null; entries: () => { url: string | null }[] } }).navigation;
  const previous = nav?.currentEntry ? nav.entries()[nav.currentEntry.index - 1]?.url : undefined;
  const usable = nav ? !!previous && !NO_RETURN.includes(new URL(previous).pathname) : window.history.length > 1;
  if (usable) router.back(); else router.push('/dashboard');
}

interface Brief { name: string; can_upgrade: boolean; access: unknown; limits: { ai_credits: number }; usage: { ai_credits: number } }

/** The signed-in workspace: grouped side rail and a working top bar. Signed-out visitors see the page alone, inside the marketing chrome. */
export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { status, email, signOut } = useAuth();
  const { t } = useI18n();
  const signedIn = status === 'in';
  // Whether this account is open. null while we are still asking.
  const [access, setAccess] = useState<AccessState | null>(null);
  const waiting = access !== null && isWaiting(access);
  const on = signedIn && access !== null && !waiting;
  useEffect(() => {
    if (!signedIn) { setAccess(null); return; }
    if (access !== null && !isWaiting(access)) return;
    // If the question cannot be asked, the pages still open: the service itself refuses anyone who is not approved.
    authed<{ state: AccessState }>('/api/account/access').then((a) => setAccess(a.state), () => setAccess('open'));
  }, [signedIn, path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (signedIn && waiting && isClosedPage(path)) router.replace('/waitlist'); }, [signedIn, waiting, path, router]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const [openArea, setOpenArea] = useState<AreaId | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [palette, setPalette] = useState(false);
  const railRef = useRef<HTMLElement>(null);
  useEffect(() => { try { setCollapsed(localStorage.getItem('bv-rail') === 'collapsed'); } catch { /* storage blocked: keep expanded */ } }, []);
  const toggleRail = () => setCollapsed((v) => { try { localStorage.setItem('bv-rail', v ? 'open' : 'collapsed'); } catch { /* ignore */ } return !v; });
  useEffect(() => { setOpenArea(null); }, [path]);
  // When a flyout opens, move focus to its first link so keyboard users can reach it with the next Tab.
  useEffect(() => { if (openArea) requestAnimationFrame(() => railRef.current?.querySelector<HTMLElement>('.rail-fly a')?.focus()); }, [openArea]);
  useEffect(() => {
    if (!openArea) return;
    const away = (e: MouseEvent) => { if (!railRef.current?.contains(e.target as Node)) setOpenArea(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpenArea(null); railRef.current?.querySelector<HTMLElement>(`[data-area="${openArea}"]`)?.focus(); } };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [openArea]);
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setPalette(true); }
      else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); setPalette(true); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [on]);

  // The marketing header and footer give way to the app's own chrome.
  useEffect(() => {
    if (!on) return;
    document.body.classList.add('in-app');
    return () => document.body.classList.remove('in-app');
  }, [on]);
  useEffect(() => { if (on) authed<Brief>('/api/account/plan').then(setBrief, () => setBrief(null)); }, [on]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [menu]);

  if (signedIn && !on && isClosedPage(path)) return <div className="wrap section"><p className="note">Loading…</p></div>;
  if (!on) return <>{children}</>;
  const left = brief ? Math.max(0, brief.limits.ai_credits - brief.usage.ai_credits) : null;
  const initial = (email ?? '?').slice(0, 1).toUpperCase();
  const active = (href: string) => path === href || (href !== '/dashboard' && path.startsWith(`${href}/`));
  const labelOf = (x: Tool) => (ITEM_KEY[x.href] ? t(ITEM_KEY[x.href]) : x.label);
  const here = toolFor(path);
  const isHere = (x: Tool) => !x.href.includes('#') && active(x.href);

  return (
    <div className={`app app-rail${collapsed ? ' rail-collapsed' : ''}`}>
      <nav className="rail" aria-label={t('app.navLabel')} ref={railRef}>
        <Link href="/dashboard" className="rail-brand" aria-label="Baalvion Research, dashboard"><b aria-hidden="true">B</b><span className="rail-label">Baalvion Research</span></Link>
        <ul className="rail-areas">
          {AREAS.map((a) => (
            <li key={a.id}>
              <button className="rail-area" data-area={a.id} aria-expanded={openArea === a.id} aria-controls="rail-fly" aria-current={here?.area === a.id ? 'true' : undefined} title={a.label} onClick={() => setOpenArea((o) => (o === a.id ? null : a.id))}>
                <span aria-hidden="true" className="rail-ico"><MenuIcon of={a.id} size={20} /></span><span className="rail-label">{a.label}</span>
              </button>
            </li>
          ))}
        </ul>
        <button className="rail-collapse" aria-pressed={collapsed} aria-label={collapsed ? 'Expand menu' : 'Collapse menu'} onClick={toggleRail}><span aria-hidden="true" className="rail-ico">{collapsed ? '»' : '«'}</span><span className="rail-label">Collapse</span></button>
        {openArea && (
          <div className="rail-fly" id="rail-fly" role="region" aria-label={AREAS.find((a) => a.id === openArea)?.label}>
            <h2>{AREAS.find((a) => a.id === openArea)?.label}</h2>
            {groupsOf(openArea).map((g, i) => (
              <div key={g.title ?? i} className="rail-group">
                {g.title && <h3>{g.title}</h3>}
                <ul>
                  {g.items.map((x) => (
                    <li key={x.href}><Link href={x.href} aria-current={isHere(x) ? 'page' : undefined} onClick={() => setOpenArea(null)}><span aria-hidden="true" className="app-ico"><MenuIcon of={x.href} /></span><span>{labelOf(x)}</span></Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </nav>
      <div className="app-body">
        <div className="app-top">
          {path !== '/dashboard' && <button type="button" className="app-back" onClick={() => goBack(router)}><span aria-hidden="true">←</span> Back</button>}
          <button type="button" className="ts-open" onClick={() => setPalette(true)} aria-label="Go to tool"><span aria-hidden="true">⌕</span><span className="ts-open-text">Go to tool…</span><kbd aria-hidden="true">/</kbd></button>
          <form className="app-search" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) router.push(`/explore?${new URLSearchParams({ q: q.trim() })}`); }}>
            <label className="sr" htmlFor="gq">{t('app.searchLabel')}</label>
            <span aria-hidden="true">⌕</span>
            <input id="gq" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('app.searchPlaceholder')} maxLength={80} />
          </form>
          <div className="app-top-right">
            <LocaleSwitcher />
            {left != null && <Link href="/ai" className="chip" title="AI credits left this month">✦ {t('app.credits', { n: left.toLocaleString() })}</Link>}
            {brief && <Link href="/plan" className="chip chip-plan">{brief.name}</Link>}
            {brief?.can_upgrade && <Link href="/plan" className="btn btn-primary btn-sm">{t('app.upgrade')}</Link>}
            <div className="app-menu" ref={menuRef}>
              <button className="avatar" aria-haspopup="menu" aria-expanded={menu} aria-label={t('app.accountMenu')} onClick={() => setMenu((m) => !m)}>{initial}</button>
              {menu && (
                <div className="acct-menu" role="menu">
                  <small title={email ?? ''}>{email}</small>
                  <Link role="menuitem" href="/account" onClick={() => setMenu(false)}>{t('app.saved')}</Link>
                  <Link role="menuitem" href="/plan" onClick={() => setMenu(false)}>{t('app.plan')}</Link>
                  <Link role="menuitem" href="/" onClick={() => setMenu(false)}>{t('app.publicSite')}</Link>
                  <button role="menuitem" onClick={signOut}>{t('app.logout')}</button>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="app-main">{children}</div>
        <ToolSearch open={palette} onClose={() => setPalette(false)} labelOf={labelOf} />
        <Link href="/help" className="help-fab" aria-label={t('app.helpFab')} title={t('app.helpFab')}>?</Link>
      </div>
    </div>
  );
}
