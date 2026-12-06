'use client';

import { cx } from '@baalvion/design';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { Loading } from './gate';
import { MeContext } from './me';
import { Button, Notice } from './ui';
import { ClientHome } from './clientHome';
import { ConfirmEmail } from './confirmEmail';
import { RenewalNotice } from './renewalNotice';
import { SupportWidget } from './supportWidget';
import { WorkspaceForm } from './workspaceForm';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { BASE_PATH } from '@/lib/session';
import { PRODUCT, STAGE } from '@/lib/text';
import type { Me, Site } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { chosenWorkspace, forgetWorkspace, openWorkspace } from '@/lib/workspace';

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { signOut, email } = useAuth();
  const { data: me, error } = useLoad(useCallback(() => api<Me>('/me'), []));
  // Read again on each page change, so a new website or score shows in the side list.
  const { data: sites } = useLoad(useCallback(() => (me?.role && me.role !== 'client' && path ? api<Site[]>('/sites') : Promise.resolve([])), [me?.role, path]));
  // The remembered workspace may belong to someone else who used this browser, or be gone.
  const stale = Boolean(me && !me.role && me.workspaces.length && chosenWorkspace());
  useEffect(() => {
    if (!stale) return;
    forgetWorkspace();
    window.location.reload();
  }, [stale]);
  const isClient = me?.role === 'client';
  const links = isClient ? [] : [
    { href: '/', label: 'Dashboard' },
    { href: '/issues', label: 'Issues' },
    { href: '/check', label: 'Check any page' },
    ...(me?.role && me.role !== 'viewer' ? [{ href: '/leads', label: 'Enquiries' }] : []),
    { href: '/team', label: 'Team' },
    ...(me?.role === 'admin' ? [{ href: '/api-access', label: 'API access' }] : []),
    ...(me?.role === 'admin' && me.workspace?.internal ? [{ href: '/customers', label: 'Customers' }, { href: '/connections', label: 'Connections' }] : []),
  ];

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="flex flex-col gap-4 border-b border-line bg-surface px-3 py-4 lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
        <Link href="/" className="px-3 text-[17px] font-semibold text-ink">{PRODUCT} <span className="ml-1 rounded bg-soft px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase tracking-wide text-deep">{STAGE}</span></Link>
        {me?.workspace && me.workspaces.length > 1 && (
          <label className="block px-3">
            <span className="mb-1 block text-[12px] font-medium text-muted">Workspace</span>
            <select className="control" value={me.workspace.id} onChange={(e) => openWorkspace(e.target.value)}>
              {me.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
        )}
        <nav aria-label="Main" className="flex flex-wrap gap-1 lg:flex-col">
          {links.map((l) => {
            const here = l.href === '/' ? path === '/' : path.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href} aria-current={here ? 'page' : undefined}
                className={cx('rounded-md px-3 py-2 font-medium', here ? 'bg-soft text-deep' : 'text-body hover:bg-sand')}>
                {l.label}
              </Link>
            );
          })}
          {me?.workspace && !isClient && !me.workspace.internal && <a href={`${BASE_PATH}/billing`} aria-current={path === '/billing' ? 'page' : undefined} className={cx('rounded-md px-3 py-2 font-medium', path === '/billing' ? 'bg-soft text-deep' : 'text-body hover:bg-sand')}>Plan</a>}
        </nav>
        {!isClient && sites && sites.length > 0 && (
          <nav aria-label="Websites" className="min-h-0 flex-1 overflow-auto">
            <p className="px-3 pb-1 text-[12px] font-medium text-muted">Websites</p>
            {sites.map((s) => (
              <Link key={s.id} href={`/sites/${s.id}`} aria-current={path === `/sites/${s.id}` ? 'page' : undefined}
                className={cx('flex justify-between gap-2 rounded-md px-3 py-2', path === `/sites/${s.id}` ? 'bg-soft text-deep' : 'hover:bg-sand')}>
                <span className="truncate">{s.name}</span><span className="tabular-nums text-muted">{s.result?.score ?? '—'}</span>
              </Link>
            ))}
          </nav>
        )}
        <div className="mt-auto space-y-2 px-3 text-[12.5px] text-muted">
          <p><a className="link" href={`${BASE_PATH}/help`}>Help guides</a></p>
          <p className="break-all">{email}{me?.role && ` · ${me.role}`}</p>
          <Button onClick={() => void signOut()}>Sign out</Button>
        </div>
      </aside>
      <main id="main" className="mx-auto w-full min-w-0 max-w-6xl px-5 py-7">
        {error && <Notice tone="error">{error}</Notice>}
        {!me && !error && <Loading />}
        {me && !me.role && !stale && (me.canCreateWorkspace
          ? (me.email ? <WorkspaceForm /> : <ConfirmEmail />)
          : <Notice tone="warn">You are signed in, but you do not have access. Ask for an invitation. During the beta only admins can use this console.</Notice>)}
        {me?.role && <MeContext.Provider value={me}>{isClient ? <ClientHome /> : <><RenewalNotice until={me.workspace?.planUntil ?? null} />{children}</>}</MeContext.Provider>}
      </main>
      <SupportWidget />
    </div>
  );
}
