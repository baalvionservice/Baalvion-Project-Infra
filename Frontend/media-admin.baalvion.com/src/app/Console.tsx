'use client';

import { useEffect, useState } from 'react';
import { getMe, type Me } from '@/lib/api';
import { plannedFor } from '@/lib/modules';
import { AuditLog } from './AuditLog';
import { Brands, Briefs } from './Brands';
import { Creators } from './Creators';
import { Inbox } from './Inbox';
import { Contracts, Finance, Network, Privacy, ReferralList, Reports, Retention, Rights } from './Operations';
import { Overview } from './Overview';
import { Documents, Security } from './Security';
import { Outbox, Support } from './Support';
import { Team } from './Team';

type View = 'overview' | 'inbox' | 'creators' | 'brands' | 'briefs' | 'support' | 'contracts' | 'rights' | 'network' | 'finance' | 'reports' | 'documents' | 'security' | 'privacy' | 'referrals' | 'retention' | 'outbox' | 'team' | 'audit';

export function Console({ onSignOut }: { onSignOut: () => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('overview');

  useEffect(() => {
    getMe().then(setMe, () => setError('Could not check your access.'));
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
  const items: [View, string, boolean][] = [
    ['overview', 'Overview', true],
    ['inbox', 'Applications', me.permissions.some((p) => p.startsWith('enquiry.'))],
    ['creators', 'Creators', can('creator.read')],
    ['brands', 'Brands', can('brand.read')],
    ['briefs', 'Campaign briefs', can('brief.read')],
    ['support', 'Support desk', can('ticket.read')],
    ['outbox', 'Email notices', can('outbox.read')],
    ['contracts', 'Contracts', can('contract.read')],
    ['rights', 'Copyright', can('rights.read')],
    ['network', 'Channel network', can('network.read')],
    ['finance', 'Finance and payouts', can('finance.read')],
    ['reports', 'Reports and system', can('report.read') || can('health.read')],
    ['referrals', 'Referrals', can('creator.read')],
    ['retention', 'Data retention', can('staff.manage')],
    ['privacy', 'Privacy requests', can('privacy.manage')],
    ['documents', 'Documents', can('documents.read')],
    ['security', 'My security', true],
    ['team', 'Team and roles', can('staff.manage')],
    ['audit', 'Audit log', can('audit.read')],
  ];

  return (
    <div className="shell">
      <nav aria-label="Admin">
        <strong>Baalvion Media</strong>
        <small>{me.label}</small>
        {items.filter(([, , show]) => show).map(([key, label]) => (
          <button key={key} aria-current={view === key ? 'page' : undefined} onClick={() => setView(key)}>{label}</button>
        ))}
        {plannedFor(me.role).map((m) => (
          <button key={m.name} disabled title="Not built yet">{m.name} · soon</button>
        ))}
        <button onClick={onSignOut}>Sign out</button>
      </nav>
      <main>
        {me.mfa_enforced && view !== 'security' && (
          <p className="banner">
            Two-factor sign-in is required for staff. If screens say you have no access, <button onClick={() => setView('security')}>set it up under My security</button>.
          </p>
        )}
        {view === 'overview' && <Overview me={me} open={setView} />}
        {view === 'inbox' && <Inbox me={me} />}
        {view === 'creators' && <Creators me={me} />}
        {view === 'brands' && <Brands me={me} />}
        {view === 'briefs' && <Briefs me={me} />}
        {view === 'support' && <Support me={me} />}
        {view === 'outbox' && <Outbox />}
        {view === 'contracts' && <Contracts me={me} />}
        {view === 'rights' && <Rights me={me} />}
        {view === 'network' && <Network me={me} />}
        {view === 'finance' && <Finance me={me} />}
        {view === 'reports' && <Reports me={me} />}
        {view === 'referrals' && <ReferralList />}
        {view === 'retention' && <Retention />}
        {view === 'privacy' && <Privacy />}
        {view === 'documents' && <Documents />}
        {view === 'security' && <Security />}
        {view === 'team' && <Team />}
        {view === 'audit' && <AuditLog />}
      </main>
    </div>
  );
}
