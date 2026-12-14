'use client';
// Staff pages about people: one creator, one company, enquiries and the staff list.
import { useState } from 'react';
import { api, useData } from '@/lib/client';
import { count, day, PLATFORM_NAMES, rupees } from '@/lib/site';
import { Act, Form, Load, Table } from '@/components/ui';
import { Badge, Card, go, Stats, two } from '@/components/kit';
import { link, List, words } from './List';

const changed = () => window.dispatchEvent(new Event('ctm:changed'));
const KYC: Record<string, string> = { none: 'Not sent', submitted: 'To check', verified: 'Verified', rejected: 'Refused' };
export const ROLE_NAMES: [string, string][] = [['campaign_manager', 'Campaign manager'], ['moderator', 'Moderator'], ['finance', 'Finance'], ['admin', 'Admin']];

const Back = ({ to, label }: { to: string; label: string }) => <p><button type="button" className="back" onClick={() => go(to)}>← {label}</button></p>;
const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => (
  <dl className="lines about">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
);

/** Refuse or verify a company. Used in the list and on the company's own page. */
export function BrandDecision({ brand, done }: { brand: any; done: () => void }) {
  const send = (status: string) => () => api(`/admin/brands/${brand.id}`, { status });
  return (
    <>
      {brand.status !== 'verified' && <Act label="Verify" kind="primary" run={send('verified')} then={done} />}
      {brand.status !== 'rejected' && <Act label="Refuse" kind="danger" confirm={`Refuse ${brand.name}? Their campaigns cannot be started while refused.`} run={send('rejected')} then={done} />}
    </>
  );
}

/* ---------- One creator ---------- */

function DeleteData({ creator, done }: { creator: any; done: () => void }) {
  return (
    <div className="danger-zone"><Card title="Delete personal data" help="Use this when the creator asks for it in writing from the email of their account.">
      <p className="sub">Removes their name, email, phone, social links, connected accounts and payout details. Money, tax and dispute records stay, as the privacy policy says. Their Baalvion sign-in account is separate and is not removed here. This cannot be undone.</p>
      <Form submit="Delete personal data" done="Deleted." onSubmit={async (v) => {
        if (!window.confirm(`Delete the personal data of ${creator.handle}? This cannot be undone.`)) throw new Error('Nothing was deleted.');
        await api(`/admin/creators/${creator.user_id}/personal-data`, { handle: v.handle }, 'DELETE');
        done();
      }} fields={[{ name: 'handle', label: `Type ${creator.handle} to confirm`, required: true }]} />
    </Card></div>
  );
}

export function CreatorPage({ userId, role }: { userId: string; role?: string }) {
  const q = useData(`/admin/creators/${userId}`);
  const reload = () => { q.reload(); changed(); };
  return (
    <>
      <Back to="people/creators" label="All creators" />
      <Load q={q}>{({ creator: c, accounts, connected, campaigns, posts, disputes, money }) => (
        <>
          <div className="welcome hello">
            <div><h2>{c.display_name}</h2><p>@{c.handle} · joined {day(c.created_at)}</p></div>
            <p className="buttons">
              <Act label={c.status === 'active' ? 'Suspend' : 'Restore'} confirm={`${c.status === 'active' ? 'Suspend' : 'Restore'} ${c.handle}?`}
                run={() => api(`/admin/creators/${c.user_id}`, { status: c.status === 'active' ? 'suspended' : 'active' })} then={reload} />
            </p>
          </div>
          <Stats items={[
            ['Account', c.status === 'active' ? 'Active' : 'Suspended', `payout check: ${KYC[c.kyc_status].toLowerCase()}`],
            ['Campaigns', count(campaigns.length), 'applied or joined'],
            ['Posts', count(posts.length), 'submitted'],
            money ? ['Owed now', rupees(money.unpaid_paise), `${rupees(money.paid_paise)} already paid`] : ['Money', 'Hidden', 'finance staff only'],
          ]} />
          <div className="two">
            <div>
              <Card title="Posts">
                <Table rows={posts} empty="No posts yet." columns={[
                  ['Campaign', (p: any) => two(p.campaign, link(p.url, PLATFORM_NAMES[p.platform]))],
                  ['Review', (p: any) => <Badge status={p.status} />],
                  ['Verified views', (p: any) => (p.verified_views == null ? 'None yet' : count(p.verified_views))],
                  ['Earned', (p: any) => rupees(p.earned_paise)],
                ]} />
              </Card>
              <Card title="Campaigns">
                <Table rows={campaigns} empty="Has not applied to any campaign." columns={[
                  ['Campaign', (p: any) => <button className="name" onClick={() => go(`campaigns/${p.campaign_id}`)}>{two(p.title, p.brand)}</button>],
                  ['Application', (p: any) => <Badge status={p.status} />],
                ]} />
              </Card>
              {money && (
                <Card title="Payouts">
                  <Table rows={money.payouts} empty="No payouts yet." columns={[
                    ['Date', (p: any) => day(p.created_at)], ['Amount', (p: any) => rupees(p.amount_paise)], ['Status', (p: any) => <Badge status={p.status} />], ['Reference', (p: any) => p.reference ?? ''],
                  ]} />
                </Card>
              )}
              {disputes.length > 0 && (
                <Card title="Disputes">
                  <Table rows={disputes} empty="" columns={[
                    ['Raised', (d: any) => day(d.created_at)], ['Message', (d: any) => d.message], ['Status', (d: any) => <Badge status={d.status} />], ['Answer', (d: any) => d.resolution ?? ''],
                  ]} />
                </Card>
              )}
            </div>
            <div>
              <Card title="Details">
                <Facts rows={[['Email', c.email], ['Phone', c.phone], ['Country', c.country], ['Language', c.language], ['Categories', c.categories.join(', ')], ['Payout account', c.payout_hint]]} />
              </Card>
              <Card title="Social accounts">
                {accounts.length === 0 && connected.length === 0 && <p className="quiet">None added yet.</p>}
                <ul className="list">
                  {connected.map((a: any) => <li key={a.platform}><div>{two(PLATFORM_NAMES[a.platform], a.title)}</div><Badge status="connected" /></li>)}
                  {accounts.map((a: any) => <li key={a.id}><div>{two(PLATFORM_NAMES[a.platform], link(a.url, a.url))}</div><Badge status={a.status} /></li>)}
                </ul>
              </Card>
              {role === 'admin' && c.email !== 'deleted@deleted.invalid' && <DeleteData creator={c} done={reload} />}
            </div>
          </div>
        </>
      )}</Load>
    </>
  );
}

/* ---------- One company ---------- */

export function CompanyPage({ id }: { id: number }) {
  const q = useData(`/admin/brands/${id}`);
  const reload = () => { q.reload(); changed(); };
  return (
    <>
      <Back to="people/companies" label="All companies" />
      <Load q={q}>{({ brand: b, members, campaigns, credits, money }) => (
        <>
          <div className="welcome hello">
            <div><h2>{b.name}</h2><p>{b.legal_name} · joined {day(b.created_at)}</p></div>
            <p className="buttons"><BrandDecision brand={b} done={reload} /></p>
          </div>
          <Stats items={[
            ['Company check', ({ pending: 'To check', verified: 'Verified', rejected: 'Refused' } as Record<string, string>)[b.status], ''],
            ['Campaigns', count(campaigns.length), 'all time'],
            money ? ['Received', rupees(campaigns.reduce((sum: number, c: any) => sum + Number(c.funded_paise), 0)), 'for campaigns'] : ['Money', 'Hidden', 'finance staff only'],
            ['Credits', count(credits.balance), 'left'],
          ]} />
          <div className="two">
            <div>
              <Card title="Campaigns">
                <Table rows={campaigns} empty="No campaigns yet." columns={[
                  ['Campaign', (c: any) => <button className="name" onClick={() => go(`campaigns/${c.id}`)}>{two(c.title, `${day(c.starts_at)} to ${day(c.ends_at)}`)}</button>],
                  ['Stage', (c: any) => <Badge status={c.status} />],
                  ['Received', (c: any) => rupees(c.funded_paise)],
                  ['Earned by creators', (c: any) => rupees(c.accrued_paise)],
                ]} />
              </Card>
              {money && (
                <Card title="Payments">
                  <Table rows={money} empty="No money received yet." columns={[
                    ['Date', (f: any) => day(f.created_at)], ['Campaign', (f: any) => f.campaign], ['Type', (f: any) => (f.kind === 'receipt' ? 'Received' : 'Refund')],
                    ['Amount', (f: any) => rupees(f.amount_paise)], ['Reference', (f: any) => f.reference], ['Status', (f: any) => <Badge status={f.status} />],
                  ]} />
                </Card>
              )}
              <Card title="Credit history">
                <Table rows={credits.history} empty="No credits yet." columns={[['Date', (h: any) => day(h.created_at)], ['What', (h: any) => h.reason], ['Credits', (h: any) => count(h.credits)]]} />
              </Card>
            </div>
            <div>
              <Card title="Details">
                <Facts rows={[['Billing email', b.contact_email], ['Phone', b.contact_phone], ['Website', b.website && link(b.website, b.website)], ['GSTIN', b.gstin]]} />
              </Card>
              <Card title="Team">
                {members.length === 0 ? <p className="quiet">Only the owner.</p> : (
                  <ul className="list">{members.map((m: any) => <li key={m.id}><div>{m.email}</div><Badge status={m.status === 'active' ? 'active' : 'pending'} label={m.status === 'active' ? 'In the team' : 'Invited'} /></li>)}</ul>
                )}
              </Card>
            </div>
          </div>
        </>
      )}</Load>
    </>
  );
}

/* ---------- Enquiries ---------- */

const STAGES = ['new', 'contacted', 'proposal', 'won', 'lost'];
const save = (e: any, body: object, done: () => void) => api(`/admin/enquiries/${e.id}`, { status: e.status, ...body })
  .then(() => { done(); changed(); }, (error) => window.alert(error.message));

export const Enquiries = ({ role }: { role?: string }) => (
  <List name="enquiries" title="Enquiries" help="Reply by email, keep a note, and move each one along." empty="No enquiries." columns={(reload) => [
    ['From', (e) => two(e.name, <>{e.email}<br />{e.company}</>)], ['About', (e) => two(words(e.topic), day(e.created_at))],
    ['Message', (e) => <>{e.message}{e.note && <div className="sub"><strong>Note:</strong> {e.note}</div>}</>],
    ['Stage', (e) => (
      <select aria-label={`Stage for ${e.name}`} value={e.status} onChange={(event) => save(e, { status: event.target.value }, reload)}>
        {STAGES.map((s) => <option key={s} value={s}>{words(s)}</option>)}
      </select>
    )],
    ['', (e) => (
      <>
        <a className="btn small" href={`mailto:${e.email}?subject=${encodeURIComponent('Your message to Control The Market')}`}>Reply</a>{' '}
        <button type="button" className="btn small" onClick={() => { const note = window.prompt('Note for your team', e.note ?? ''); if (note !== null) save(e, { note }, reload); }}>Note</button>{' '}
        {role === 'admin' && <Act label="Delete" kind="danger" confirm={`Delete the message from ${e.name}? This cannot be undone.`} run={() => api(`/admin/enquiries/${e.id}`, undefined, 'DELETE')} then={reload} />}
      </>
    )],
  ]} />
);

/* ---------- Staff ---------- */

export function Staff({ me }: { me?: string }) {
  const staff = useData<any[]>('/admin/list/staff');
  const invites = useData<any[]>('/admin/staff-invites');
  const [sent, setSent] = useState<string>();
  return (
    <div className="two">
      <Card title="Staff" help="People who can use this panel. Platform super admins always can, and are not listed.">
        <Load q={staff}>{(rows) => <Table rows={rows} empty="Only platform super admins have access." columns={[
          ['Name', (s: any) => two(s.name, <code title={s.user_id}>User {String(s.user_id).slice(0, 8)}</code>)],
          ['Role', (s: any) => (
            <select aria-label={`Role of ${s.name}`} value={s.role} disabled={s.user_id === me}
              onChange={(e) => api('/admin/staff', { user_id: s.user_id, name: s.name, role: e.target.value }).then(staff.reload, (error) => window.alert(error.message))}>
              {ROLE_NAMES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )],
          ['', (s: any) => (s.user_id === me ? <span className="quiet">You</span>
            : <Act label="Remove access" kind="danger" confirm={`Remove ${s.name}? They will no longer be able to open this panel.`} run={() => api(`/admin/staff/${s.user_id}`, undefined, 'DELETE')} then={staff.reload} />)],
        ]} />}</Load>
        {(invites.data?.length ?? 0) > 0 && (
          <>
            <h3 className="gap">Invited, not signed in yet</h3>
            <ul className="list">
              {invites.data!.map((i) => (
                <li key={i.email}>
                  <div>{two(i.name, `${i.email} · ${ROLE_NAMES.find(([value]) => value === i.role)?.[1]} · until ${day(i.expires_at)}`)}</div>
                  <Act label="Cancel" run={() => api(`/admin/staff-invites/${encodeURIComponent(i.email)}`, undefined, 'DELETE')} then={invites.reload} />
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <Card title="Add a staff member" help="They sign in with this email, after verifying it, and get access.">
        <Form submit="Invite" onSubmit={async (v) => { const r = await api('/admin/staff-invites', v); invites.reload(); setSent(r.email); }} fields={[
          { name: 'email', label: 'Their email', type: 'email', required: true },
          { name: 'name', label: 'Name', required: true },
          { name: 'role', label: 'Role', type: 'select', options: ROLE_NAMES },
        ]} />
        {sent && <p className="note" role="status">Invited. Ask {sent} to open <strong>/admin</strong> on this site and sign in with that email within 7 days. No email is sent from here.</p>}
      </Card>
    </div>
  );
}
