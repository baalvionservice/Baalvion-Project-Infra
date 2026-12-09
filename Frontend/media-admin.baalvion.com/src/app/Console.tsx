'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchData, fetchPage, getAccount, getMe, type Me } from '@/lib/api';
import type { MyDayData } from './MyDay';
import { QUEUES, SCREENS, type Focus, type View } from '@/lib/nav';
import { AuditLog } from './AuditLog';
import { Brands, Briefs } from './Brands';
import { CommandPalette } from './CommandPalette';
import { Guide } from './Guide';
import { Creators } from './Creators';
import { Announcements, RegionalTeams } from './Regions';
import { Inbox } from './Inbox';
import { NetworkHome } from './NetworkHome';
import { Contracts, Finance, Network, Privacy, ReferralList, Reports, Retention, Rights } from './Operations';
import { Overview, type Totals } from './Overview';
import { Production } from './Production';
import { ScheduleQueue } from './ScheduleQueue';
import { ChannelResearch } from './ChannelResearch';
import { ResearchControl } from './ResearchControl';
import { CompanyChannels } from './CompanyChannels';
import { Documents, Security } from './Security';
import { PayoutAccounts } from './PayoutAccounts';
import { Outbox, Support } from './Support';
import { Team } from './Team';
import { Alert, Avatar, title } from './ui/kit';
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
  const [day, setDay] = useState<MyDayData | null>(null);
  const [dayFailed, setDayFailed] = useState(false);
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('media-admin-sidebar') === 'closed'; } catch { return false; } });
  const [menuOpen, setMenuOpen] = useState(false);

  const [mfaMissing, setMfaMissing] = useState(false);
  const checkMfa = useCallback(() => {
    getAccount().then((account) => setMfaMissing(account.mfaEnabled !== true), () => undefined);
  }, []);

  useEffect(() => {
    getMe().then(setMe, () => setError('Could not check your access.'));
    checkMfa();
  }, [checkMfa]);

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
    fetchData<MyDayData>('my-day').then((data) => { setDay(data); setDayFailed(false); }, () => setDayFailed(true));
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
    setMenuOpen(false);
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
  // Until two-factor sign-in is set up, only that screen is offered. The service enforces it too.
  const locked = Boolean(me.mfa_enforced) && mfaMissing;
  const screens = SCREENS.filter((s) => (locked ? s.view === 'security' : s.show(can, me)));
  const current = screens.find((s) => s.view === view) ?? screens[0];
  const sections = [...new Set(screens.map((s) => s.group))];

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

  function toggleSidebar() {
    setCollapsed(!collapsed);
    try { localStorage.setItem('media-admin-sidebar', collapsed ? 'open' : 'closed'); } catch { /* private browsing */ }
  }

  const props = { me, focus };
  const alerts = day?.alerts.reduce((sum, group) => sum + group.count, 0) ?? 0;
  const key = `${current.view}:${focus?.nonce ?? 0}`;

  return (
    <div className={`shell${collapsed ? ' collapsed' : ''}${menuOpen ? ' menuopen' : ''}`}>
      <aside className="sidebar">
        <button className="wordmark" onClick={() => navigate(screens[0].view)}>
          <b>b</b><span className="name">Baalvion <span>Media Network</span></span>
        </button>
        <nav aria-label="Main">
          {sections.map((section) => (
            <div key={section} className="navgroup">
              <h2>{section}</h2>
              {screens.filter((s) => s.group === section).map((s) => (
                <button key={s.view} title={`${s.label}: ${s.about}`} aria-current={current.view === s.view ? 'page' : undefined} onClick={() => navigate(s.view)}>
                  <Icon name={s.icon} size={16} />
                  <span className="name">{s.label}</span>
                  {badge(waiting(s.view))}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <button className="collapse" onClick={toggleSidebar} aria-pressed={collapsed} title={collapsed ? 'Expand menu' : 'Collapse menu'}>
          <Icon name="menu" size={16} /> <span className="name">Collapse menu</span>
        </button>
      </aside>
      {menuOpen && <button className="scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}

      <div className="workspace">
        <header className="topbar">
          <button className="icon menubutton" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Icon name="menu" /></button>
          <div className="crumbwrap">
            <p className="crumbs">{current.group} <span>/</span> <b>{current.label}</b></p>
            <p className="crumbabout">{current.about}</p>
          </div>
          <div className="tools">
            {!locked && day && (
              <button className="icon alertbell" aria-label={`${alerts} alerts`} title="Alerts" onClick={() => navigate('overview')}>
                <Icon name="alert" />
                {alerts > 0 && <span className="count">{alerts}</span>}
              </button>
            )}
            <button className="searchbutton" aria-label="Search" onClick={() => setSearching(true)}>
              <Icon name="search" size={15} /> <span>Search records and screens</span> <kbd>Ctrl K</kbd>
            </button>
            <button className="icon" aria-label="Switch light or dark theme" title="Light or dark" onClick={toggleTheme}>
              <Icon name="moon" />
            </button>
            <span className="who"><Avatar name={me.label ?? '?'} /><span><b>{me.label}</b><small>{title(me.role ?? '')}</small></span></span>
            <button className="icon" aria-label="Sign out" title="Sign out" onClick={onSignOut}>
              <Icon name="logout" />
            </button>
          </div>
        </header>
        <main className={current.view === 'overview' ? 'content today' : 'content'}>
          {locked && <Alert tone="warn">Set up two-factor sign-in to use the admin panel.</Alert>}
          <div key={key}>
            {current.view === 'guide' && <Guide me={me} screens={screens} open={navigate} />}
            {current.view === 'home' && <NetworkHome me={me} open={navigate} />}
            {current.view === 'overview' && <Overview me={me} totals={totals} open={navigate} day={day} dayFailed={dayFailed} />}
            {current.view === 'production' && <Production {...props} />}
            {current.view === 'schedule' && <ScheduleQueue {...props} />}
            {current.view === 'research' && <ChannelResearch me={me} />}
            {current.view === 'platform' && <ResearchControl me={me} />}
          {current.view === 'ourchannels' && <CompanyChannels me={me} />}
            {current.view === 'inbox' && <Inbox {...props} />}
            {current.view === 'creators' && <Creators {...props} />}
            {current.view === 'brands' && <Brands {...props} />}
            {current.view === 'briefs' && <Briefs {...props} />}
            {current.view === 'support' && <Support {...props} />}
            {current.view === 'outbox' && <Outbox />}
            {current.view === 'contracts' && <Contracts {...props} />}
            {current.view === 'rights' && <Rights {...props} />}
            {current.view === 'network' && <Network {...props} />}
            {current.view === 'finance' && <Finance me={me} />}
            {current.view === 'reports' && <Reports me={me} />}
            {current.view === 'referrals' && <ReferralList />}
            {current.view === 'regions' && <RegionalTeams me={me} />}
            {current.view === 'announcements' && <Announcements {...props} />}
            {current.view === 'retention' && <Retention />}
            {current.view === 'privacy' && <Privacy />}
            {current.view === 'documents' && <Documents focus={focus} />}
            {current.view === 'payoutaccounts' && <PayoutAccounts me={me} focus={focus} />}
            {current.view === 'security' && <Security onChanged={checkMfa} />}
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
