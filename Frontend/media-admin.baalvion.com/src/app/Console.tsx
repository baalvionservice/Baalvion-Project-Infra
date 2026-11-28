'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPage, getMe, type Me } from '@/lib/api';
import { QUEUES, SCREENS, type Focus, type View } from '@/lib/nav';
import { AuditLog } from './AuditLog';
import { Brands, Briefs } from './Brands';
import { CommandPalette } from './CommandPalette';
import { Creators } from './Creators';
import { Inbox } from './Inbox';
import { NetworkHome } from './NetworkHome';
import { Contracts, Finance, Network, Privacy, ReferralList, Reports, Retention, Rights } from './Operations';
import { Overview, type Totals } from './Overview';
import { Production } from './Production';
import { Documents, Security } from './Security';
import { Outbox, Support } from './Support';
import { Team } from './Team';
import { Alert } from './ui/kit';
import { FeedbackHost } from './ui/feedback';
import { Icon } from './ui/icons';

const viewFromAddress = () => window.location.hash.slice(1) as View;

export function Console({ onSignOut }: { onSignOut: () => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>(viewFromAddress);
  const [focus, setFocus] = useState<(Focus & { view: View; nonce: number }) | undefined>();
  const [totals, setTotals] = useState<Totals>({});
  const [searching, setSearching] = useState(false);
  const countedAt = useRef(0);

  useEffect(() => {
    getMe().then(setMe, () => setError('Could not check your access.'));
  }, []);

  // The address holds the current screen, so reload and the back button keep your place.
  useEffect(() => {
    const onHash = () => {
      const next = viewFromAddress();
      setView(next);
      // A search result belongs to one screen; never carry it to another.
      setFocus((target) => (target?.view === next ? target : undefined));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const count = useCallback((who: Me) => {
    countedAt.current = Date.now();
    for (const queue of QUEUES.filter((q) => who.permissions.includes(q.permission))) {
      fetchPage(`${queue.path}&limit=1`).then(
        ({ total }) => setTotals((current) => ({ ...current, [queue.label]: total })),
        () => undefined,
      );
    }
  }, []);

  // Counts go stale as work is done; refresh them on navigation, but not on every click.
  useEffect(() => {
    if (me?.role && (view === 'overview' || Date.now() - countedAt.current > 20_000)) count(me);
  }, [me, view, count]);

  const navigate = useCallback((next: View, target?: Focus) => {
    setFocus(target ? { ...target, view: next, nonce: Date.now() } : undefined);
    setView(next);
    window.location.hash = next;
    window.scrollTo(0, 0);
  }, []);

  if (!me || !me.role) {
    return (
      <main className="login">
        <div className="card">
          <h1>{me ? 'No access yet' : error || 'Loading…'}</h1>
          {me && (
            <p>
              Ask a super admin to add you. Your account ID is <b>{me.user_id}</b>.
            </p>
          )}
          {(me || error) && <button onClick={onSignOut}>Sign out</button>}
        </div>
      </main>
    );
  }

  const can = (permission: string) => me.permissions.includes(permission);
  const screens = SCREENS.filter((s) => s.show(can, me));
  const current = screens.find((s) => s.view === view) ?? screens[0];
  const sections = [...new Set(screens.map((s) => s.group))];
  const siblings = screens.filter((s) => s.group === current.group);

  // Undefined until every queue behind a screen has answered.
  const waiting = (screen: View) => {
    const queues = QUEUES.filter((q) => q.view === screen && can(q.permission));
    if (!queues.length || queues.some((q) => totals[q.label] === undefined)) return 0;
    return queues.reduce((sum, q) => sum + totals[q.label], 0);
  };
  const badge = (n: number) => n > 0 && <span className="count" aria-label={`${n} waiting`}>{n.toLocaleString()}</span>;

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('media-admin-theme', next); } catch { /* private browsing */ }
  }

  const props = { me, focus };
  const key = `${current.view}:${focus?.nonce ?? 0}`;

  return (
    <div>
      <header className="masthead">
        <button className="wordmark" onClick={() => navigate(screens[0].view)}>baalvion<span>media</span></button>
        <nav aria-label="Sections">
          {sections.map((section) => {
            const inside = screens.filter((s) => s.group === section);
            // Settings opens on its first page; its badge is the sum of what is waiting inside.
            return (
              <button key={section} aria-current={current.group === section ? 'page' : undefined} onClick={() => navigate(inside[0].view)}>
                {section}
                {badge(inside.reduce((sum, s) => sum + waiting(s.view), 0))}
              </button>
            );
          })}
        </nav>
        <div className="tools">
          <button className="searchbutton" aria-label="Search" onClick={() => setSearching(true)}>
            <Icon name="search" size={15} /> <span>Search anything</span> <kbd>⌘K</kbd>
          </button>
          <button className="icon" aria-label="Switch light or dark theme" title="Light or dark" onClick={toggleTheme}>
            <Icon name="moon" />
          </button>
          <button className="icon" aria-label="Sign out" title={`Sign out (${me.label})`} onClick={onSignOut}>
            <Icon name="logout" />
          </button>
        </div>
      </header>
      {siblings.length > 1 && (
        <nav className="subnav" aria-label={current.group}>
          {siblings.map((s) => (
            <button key={s.view} aria-current={current.view === s.view ? 'page' : undefined} onClick={() => navigate(s.view)}>
              {s.label}
              {badge(waiting(s.view))}
            </button>
          ))}
        </nav>
      )}

      <div>
        <main className={current.view === 'overview' ? 'content today' : 'content'}>
          {me.mfa_enforced && current.view !== 'security' && (
            <Alert tone="warn">
              Two-factor sign-in is required for staff. If screens say you have no access,{' '}
              <button className="link" onClick={() => navigate('security')}>set it up under My security</button>.
            </Alert>
          )}
          <div key={key}>
            {current.view === 'home' && <NetworkHome me={me} open={navigate} />}
            {current.view === 'overview' && <Overview me={me} totals={totals} open={navigate} />}
            {current.view === 'production' && <Production {...props} />}
            {current.view === 'inbox' && <Inbox {...props} />}
            {current.view === 'creators' && <Creators {...props} />}
            {current.view === 'brands' && <Brands {...props} />}
            {current.view === 'briefs' && <Briefs {...props} />}
            {current.view === 'support' && <Support {...props} />}
            {current.view === 'outbox' && <Outbox />}
            {current.view === 'contracts' && <Contracts me={me} />}
            {current.view === 'rights' && <Rights me={me} />}
            {current.view === 'network' && <Network me={me} />}
            {current.view === 'finance' && <Finance me={me} />}
            {current.view === 'reports' && <Reports me={me} />}
            {current.view === 'referrals' && <ReferralList />}
            {current.view === 'retention' && <Retention />}
            {current.view === 'privacy' && <Privacy />}
            {current.view === 'documents' && <Documents />}
            {current.view === 'security' && <Security />}
            {current.view === 'team' && <Team />}
            {current.view === 'audit' && <AuditLog />}
          </div>
        </main>
      </div>

      {searching && <CommandPalette me={me} screens={screens} open={navigate} close={() => setSearching(false)} />}
      <FeedbackHost />
    </div>
  );
}
