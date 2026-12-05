'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { authed } from '@/lib/auth';

interface PlanInfo { name: string; limits: Record<string, number>; usage: Record<string, number> }

interface Mod { href: string; name: string; about: string; use?: { key: string; unit: string } }
const MODULES: Mod[] = [
  { href: '/extension', name: 'Browser extension', about: 'See opportunity scores on YouTube itself, check a title in Studio, and save to your account. Works in Chrome.' },
  { href: '/thumbnails', name: 'Thumbnails', about: 'Make a thumbnail, see it at phone size and check it against YouTube’s rules. The optional AI review uses monthly credits.', use: { key: 'ai_credits', unit: 'credits' } },
  { href: '/clips', name: 'Short clips', about: 'Cut tall or square clips from your own video, with captions on the picture. Your video stays on your device. Finding moments with AI uses monthly credits.', use: { key: 'ai_credits', unit: 'credits' } },
  { href: '/ai', name: 'AI help', about: 'Ideas, titles, script outlines and a written review of your numbers. Uses monthly credits.', use: { key: 'ai_credits', unit: 'credits' } },
  { href: '/protect', name: 'Protect', about: 'Check a title, description or script for policy and copyright risks before you publish.', use: { key: 'risk_checks', unit: 'checks' } },
  { href: '/business', name: 'Business', about: 'Brand deals, deliverables, invoices and payments in your own currency.', use: { key: 'deals', unit: 'deals' } },
  { href: '/workspace', name: 'Workspace', about: 'Move a video from idea to published with a checklist, due dates and approvals.' },
  { href: '/projects', name: 'Projects', about: 'Group a channel, keywords, competitors and a workspace under one name.' },
  { href: '/rank', name: 'Rank tracking', about: 'Record where a video or channel appears in YouTube search for a keyword, day by day.' },
  { href: '/reports', name: 'My reports', about: 'Templates and a builder for reports from your own data. CSV and print.' },
];

const LATER = [
  { name: 'Keyword search volume', why: 'YouTube does not publish it. It needs a paid data provider, which is not connected yet.' },
  { name: 'Reports sent by email on a schedule', why: 'Not built. Reports are opened and exported inside the app.' },
  { name: 'Team roles across all tools', why: 'Workspaces have members and approvals; roles for the other tools are not built.' },
];

/** The modules that exist in this product. Nothing here is sold separately and nothing is shown that is not built. */
export function AppCenter() {
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  useEffect(() => { authed<PlanInfo>('/api/account/plan').then(setPlan, () => setPlan(null)); }, []);
  return (
    <div className="dash">
      <header className="dhero"><div>
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true"> › </span><span>App Center</span></nav>
        <h1>App Center</h1>
        <p className="muted">Every module in Baalvion Research, with what it does and, where the plan limits it, how much you have used. All of them are part of your plan{plan ? ` (${plan.name})` : ''}; nothing here is sold separately.</p>
      </div></header>
      <div className="rep-cards">
        {MODULES.map((m) => {
          const lim = m.use && plan ? plan.limits[m.use.key] : null; const used = m.use && plan ? plan.usage[m.use.key] : null;
          return (
            <section key={m.href} className="dcard app-mod">
              <h2>{m.name}</h2>
              <p className="muted">{m.about}</p>
              {lim != null && used != null && <p><strong>{used.toLocaleString()}</strong> of {lim.toLocaleString()} {m.use?.unit} used</p>}
              <Link className="btn btn-primary" href={m.href}>Open</Link>
            </section>
          );
        })}
      </div>
      <h2>Not available yet</h2>
      <div className="rep-cards">
        {LATER.map((l) => <section key={l.name} className="dcard"><h3>{l.name} <span className="chip">Not built</span></h3><p className="muted">{l.why}</p></section>)}
      </div>
      <p className="muted">Looking for something Semrush has, like backlinks? See <Link href="/not-available">what YouTube data cannot show</Link>.</p>
    </div>
  );
}
