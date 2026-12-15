'use client';
// The pieces every signed-in screen is built from: admin, brand and creator.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, auth, restore, signOut } from '@/lib/client';
import { count, PLATFORM_NAMES } from '@/lib/site';
import { Mark } from './Mark';
import './panel.css';

const ICONS: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  campaigns: 'M3 10v4h4l9 5V5L7 10H3zm16-1a4 4 0 010 6M8 15l1 5h3',
  review: 'M9 11l3 3 8-8M20 12v7a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1h10',
  people: 'M16 20v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 10a4 4 0 100-8 4 4 0 000 8zm13 10v-2a4 4 0 00-3-4M16 2a4 4 0 010 8',
  money: 'M3 7a2 2 0 012-2h13v4M3 7v11a2 2 0 002 2h15a1 1 0 001-1v-9a1 1 0 00-1-1H5a2 2 0 01-2-2zm14 8h.01',
  plans: 'M3 12l9-9h8v8l-9 9-8-8zm13-5h.01',
  enquiries: 'M4 5h16v14H4zM4 6l8 7 8-7',
  team: 'M12 7v5l3 3M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  security: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6l8-3zm-3 9l2 2 4-4',
  upload: 'M12 16V4m0 0L7 9m5-5l5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3',
  add: 'M12 5v14M5 12h14',
  video: 'M4 6h11a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V7a1 1 0 011-1zm12 4l5-3v10l-5-3',
  posts: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  company: 'M4 21V4a1 1 0 011-1h9a1 1 0 011 1v17M15 9h4a1 1 0 011 1v11M2 21h20M8 7h3M8 11h3M8 15h3',
  link: 'M10 14a4 4 0 006 .5l3-3a4 4 0 00-5.500-5.500L12 7.500M14 10a4 4 0 00-6-.5l-3 3A4 4 0 0010.500 18l1.500-1.500',
  help: 'M12 21a9 9 0 100-18 9 9 0 000 18zm-2.500-11.500a2.500 2.500 0 115 0c0 1.700-2.500 2-2.500 3.500m0 3.500h.01',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9a8 8 0 0116 0',
};
export const Icon = ({ name }: { name: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
);

/** The address after # names the screen, so reload and the back button work. */
export const go = (to: string) => { window.location.hash = to; };
export function useRoute(): [string, string] {
  const [hash, setHash] = useState('');
  useEffect(() => {
    const read = () => { setHash(window.location.hash.slice(1)); window.scrollTo(0, 0); };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const [page = '', part = ''] = hash.split('/');
  return [page || 'home', part];
}

/** Data for the menu and home screen: read again after every change and every move between screens. A null path reads nothing. */
export function useLive<T = any>(path: string | null) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const reload = useCallback(() => {
    if (path) api<T>(path).then((data) => setState({ data })).catch((e) => setState({ error: e.message }));
  }, [path]);
  useEffect(() => {
    setState({});
    reload();
    window.addEventListener('hashchange', reload);
    window.addEventListener('ctm:changed', reload);
    return () => { window.removeEventListener('hashchange', reload); window.removeEventListener('ctm:changed', reload); };
  }, [reload]);
  return { ...state, reload };
}

export type NavItem = { id: string; label: string; icon: string; waiting?: number };

/** A new account has to open the link in its email before it can save anything. */
function VerifyEmail() {
  const [email, setEmail] = useState<string>();
  const [sent, setSent] = useState<string>();
  useEffect(() => { api('/account').then((a) => a.email_needed && setEmail(a.email ?? '')).catch(() => {}); }, []);
  if (email === undefined) return null;
  return (
    <div className="note warn" role="status">
      <p><strong>Verify your email first.</strong> We sent a link to {email || 'your email address'} from Control The Market (noreply@baalvion.com). Check your spam folder too. Open the link, then come back here. You cannot save your details until you do.</p>
      <p>
        <button type="button" className="btn small primary" onClick={() => window.location.reload()}>I have opened the link</button>{' '}
        {email && <button type="button" className="btn small" onClick={() => auth('resend-verification', { email }).then(() => setSent('Sent. Check your inbox and spam folder.'), (e) => setSent(e.message))}>Send the link again</button>}{' '}
        {sent}
      </p>
    </div>
  );
}

export function Shell({ tag, path, groups, page, title, help, notice, children }: {
  tag: string; path: string; groups: [string, NavItem[]][]; page: string; title: string; help: string; notice?: React.ReactNode; children: React.ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => { restore().then((ok) => (ok ? setReady(true) : window.location.replace(`/login?next=${path}`))); }, [path]);
  useEffect(() => setOpen(false), [page]);
  return (
    <div className={`app ${tag === 'Brand' ? 'for-brand' : ''}`}>
      <a href="#content" className="skip">Skip to content</a>
      <aside className={`side ${open ? 'open' : ''}`}>
        <div className="brand"><Link href="/" className="logo"><Mark size={22} /><span className="word">Control<span>The</span>Market</span></Link><span className="tag">{tag}</span></div>
        <nav aria-label={tag}>
          {groups.map(([name, items]) => (
            <div key={name || 'top'}>
              {name && <p>{name}</p>}
              {items.map((item) => (
                <button key={item.id} aria-current={page === item.id ? 'page' : undefined} onClick={() => { setOpen(false); go(item.id); }}
                  aria-label={item.waiting ? `${item.label}, ${item.waiting} waiting` : item.label}>
                  <Icon name={item.icon} /><span>{item.label}</span>
                  {item.waiting ? <b aria-hidden="true">{count(item.waiting)}</b> : null}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="foot"><Link href="/">View public site</Link><button onClick={signOut}>Sign out</button></div>
      </aside>
      {open && <div className="shade" onClick={() => setOpen(false)} />}
      <main id="content">
        <header className="top">
          <button className="burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(true)}>☰</button>
          <div><h1>{title}</h1><p>{help}</p></div>
        </header>
        <div className="body">{ready ? <><VerifyEmail />{notice}{children}</> : <p className="muted" role="status">Checking your session…</p>}</div>
      </main>
    </div>
  );
}

const TONES: Record<string, string> = {
  active: 'good', approved: 'good', verified: 'good', paid: 'good', accepted: 'good', done: 'good', funded: 'good', won: 'good', ready: 'good', resolved: 'good', dismissed: 'good', connected: 'good',
  review: 'wait', priced: 'wait', pending: 'wait', submitted: 'wait', applied: 'wait', open: 'wait', prepared: 'wait', sending: 'wait', new: 'wait', paused: 'wait', capped: 'wait', contacted: 'wait', proposal: 'wait',
  rejected: 'bad', failed: 'bad', cancelled: 'bad', confirmed: 'bad', suspended: 'bad', lost: 'bad', halted: 'bad',
};
/** A status as a coloured label. The words say it too; colour is only a help. */
export const Badge = ({ status, label }: { status: string; label?: string }) => (
  <span className={`badge ${TONES[status] ?? ''}`}>{label ?? status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' ')}</span>
);

export const Card = ({ title, help, action, children }: { title?: React.ReactNode; help?: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section className="panel">
    {(title || action) && <div className="head"><div>{title && <h2>{title}</h2>}{help && <p>{help}</p>}</div>{action}</div>}
    {children}
  </section>
);

export const Step = ({ n, title, help, children }: { n: number; title: string; help?: string; children: React.ReactNode }) => (
  <section className="panel step">
    <div className="head"><b aria-hidden="true">{n}</b><div><h2>{title}</h2>{help && <p>{help}</p>}</div></div>
    {children}
  </section>
);

export const Stats = ({ items }: { items: [string, React.ReactNode, React.ReactNode?][] }) => (
  <div className="stat-row">
    {items.map(([label, value, under]) => <div className="stat" key={label}><p>{label}</p><strong>{value}</strong><span>{under}</span></div>)}
  </div>
);

export type Todo = { key: string; to: string; label: string; help: string; n?: number };
/** What to do next, one line each. */
export const Todos = ({ items }: { items: Todo[] }) => (
  <Card title="Needs your action" help={items.length ? 'Start from the top.' : undefined}>
    {items.length === 0 ? <p className="quiet">You are all caught up. Nothing is waiting.</p> : (
      <ul className="todo">
        {items.map((t) => (
          <li key={t.key}><button onClick={() => go(t.to)}><b>{t.n ? count(t.n) : '!'}</b><span><strong>{t.label}</strong><small>{t.help}</small></span><em>Open →</em></button></li>
        ))}
      </ul>
    )}
  </Card>
);

export function Segments({ value, onChange, options }: { value: string; onChange: (id: string) => void; options: { id: string; label: string; waiting?: number }[] }) {
  return (
    <div className="segments">
      {options.map((o) => (
        <button key={o.id} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.label}{o.waiting ? <b>{count(o.waiting)}</b> : null}</button>
      ))}
    </div>
  );
}

/** A bold line with a quieter one under it. */
export const two = (main: React.ReactNode, under: React.ReactNode) => <><strong>{main}</strong><div className="sub">{under}</div></>;
/** "1 post", "2 posts". */
export const many = (n: number, word: string) => `${count(n)} ${word}${n === 1 ? '' : 's'}`;

/** Checked and reported views for each platform, as bars. */
export function PlatformBars({ reach }: { reach: { platforms: any[]; connected?: any[] } }) {
  const top = Math.max(1, ...reach.platforms.map((p) => Math.max(p.reported, p.verified)));
  if (!reach.platforms.length) return <p className="quiet">No posts yet.</p>;
  return (
    <ul className="bars">
      {reach.platforms.map((p) => {
        const linked = reach.connected?.find((c) => c.platform === p.platform)?.accounts;
        return (
          <li key={p.platform}>
            <div><strong>{PLATFORM_NAMES[p.platform]}</strong><span className="sub">{many(p.posts, 'post')}{linked ? ` · ${many(linked, 'connected account')}` : ''}</span></div>
            <div className="bar" aria-hidden="true"><i style={{ width: `${(p.verified * 100) / top}%` }} /></div>
            <div className="sub">{count(p.verified)} checked · {count(p.reported)} reported</div>
          </li>
        );
      })}
    </ul>
  );
}
