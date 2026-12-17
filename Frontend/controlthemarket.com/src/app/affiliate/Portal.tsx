'use client';
import { useState } from 'react';
import { api, useData } from '@/lib/client';
import { count, day, rupees } from '@/lib/site';
import { Form, Load, Table } from '@/components/ui';
import { Badge, Card, NavItem, Shell, Stats, useRoute } from '@/components/kit';

const changed = () => window.dispatchEvent(new Event('ctm:changed'));


const stateOf = (r: any) => {
  if (!r.commission_status) return ['wait', 'Signed up, has not paid yet'];
  if (r.commission_status === 'void') return ['bad', 'Cancelled'];
  if (r.payout_status === 'paid') return ['good', 'Paid to you'];
  if (r.payout_id) return ['wait', 'In a payout'];
  return new Date(r.releases_at) > new Date() ? ['wait', `Held until ${day(r.releases_at)}`] : ['good', 'Ready to pay out'];
};

function Apply({ rules, existing, reload }: { rules: any; existing?: any; reload: () => void }) {
  return (
    <Card title={existing ? 'Apply again' : 'Join the affiliate program'} help={`When a company you refer pays for its first monthly plan, you earn ${rules.percent}% of that payment.`}>
      {existing?.status === 'rejected' && <p className="note warn">Your last application was not accepted{existing.status_note ? `: ${existing.status_note}` : '.'} You can change it and apply again.</p>}
      <Form submit="Send application" done="Sent. We will reply here." onSubmit={async (v) => { await api('/affiliate/apply', v); reload(); changed(); }} fields={[
        { name: 'name', label: 'Your name', required: true, value: existing?.name },
        { name: 'email', label: 'Email', type: 'email', required: true, value: existing?.email },
        { name: 'channel', label: 'Where will you share your link? Say what it is and how many people it reaches.', type: 'textarea', required: true, value: existing?.channel },
        { name: 'website', label: 'Website or channel address (optional)', type: 'url', value: existing?.website },
        { name: 'accept_terms', label: 'I have read and accept the affiliate program terms (see the link in the footer of the public site).', type: 'check' },
      ]} />
    </Card>
  );
}

function Home({ a, rules }: { a: any; rules: any }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Card title="Your link" help={`Anyone who opens it and creates a company account in the next 30 days is credited to you. You earn ${rules.percent}% of that company’s first monthly payment.`}>
        <div className="link-box">
          <input readOnly value={a.link} aria-label="Your affiliate link" onFocus={(e) => e.currentTarget.select()} />
          <button className="btn primary" onClick={() => navigator.clipboard.writeText(a.link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}>{copied ? 'Copied' : 'Copy link'}</button>
        </div>
      </Card>
      <Stats items={[
        ['Visits', count(a.visits), 'people who opened your link'],
        ['Companies signed up', count(a.signups)],
        ['Paid their first month', count(a.paying)],
        ['Held', rupees(a.holding_paise), `released after ${rules.hold_days} days`],
        ['Ready to pay out', rupees(a.payable_paise), a.payable_paise >= rules.min_payout_paise ? 'we will prepare a payout' : `from ${rupees(rules.min_payout_paise)}`],
        ['Paid to you', rupees(a.paid_paise)],
      ]} />
      <Card title="Your referrals" help="Company names are private, so each referral shows only when it happened.">
        <Table rows={a.referrals} empty="No company has signed up through your link yet." columns={[
          ['Signed up', (r) => day(r.signed_up_at)],
          ['Status', (r) => { const [tone, label] = stateOf(r); return <Badge status={tone === 'good' ? 'paid' : tone === 'bad' ? 'rejected' : 'pending'} label={label} />; }],
          ['You earn', (r) => (r.amount_paise && r.commission_status !== 'void' ? <strong>{rupees(r.amount_paise)}</strong> : '—')],
        ]} />
      </Card>
    </>
  );
}

function Payouts({ a, rules, reload }: { a: any; rules: any; reload: () => void }) {
  const [method, setMethod] = useState('upi');
  return (
    <>
      <Card title="Where we pay you" help={a.payout_hint ? `Saved: ${a.payout_hint}. Save again to change it.` : 'Add this before your first payout. It is stored encrypted, and we show only the last digits.'}>
        <Form submit="Save payout details" done="Saved." onSubmit={async (v) => { await api('/affiliate/payout-details', { ...v, method }, 'PUT'); reload(); }} fields={[
          { name: 'legal_name', label: 'Name on the account', required: true },
          ...(method === 'upi' ? [{ name: 'upi_id', label: 'UPI ID', required: true }]
            : method === 'bank' ? [{ name: 'account_number', label: 'Account number', required: true }, { name: 'ifsc', label: 'IFSC', required: true }]
              : [{ name: 'iban', label: 'IBAN or account number', required: true }, { name: 'swift', label: 'SWIFT code', required: true }]),
          { name: 'pan', label: 'PAN (India, if you have one)' },
        ]}>
          <label>How should we pay you?
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="upi">UPI</option><option value="bank">Bank transfer in India</option><option value="international">Bank transfer outside India</option>
            </select>
          </label>
        </Form>
      </Card>
      <Card title="Payouts" help={`A payout starts from ${rupees(rules.min_payout_paise)}. Two of our staff approve each one. Tax is deducted where the law requires it.`}>
        <Table rows={a.payouts} empty="No payouts yet." columns={[
          ['Date', (p) => day(p.created_at)], ['Amount', (p) => <strong>{rupees(p.amount_paise)}</strong>],
          ['Status', (p) => <Badge status={p.status} label={({ prepared: 'Being checked', approved: 'Approved', paid: 'Paid', failed: 'Did not go through' } as Record<string, string>)[p.status]} />],
          ['Bank reference', (p) => p.reference ?? '—'],
        ]} />
      </Card>
    </>
  );
}

function Rules({ rules }: { rules: any }) {
  return (
    <Card title="How it works">
      <ul className="checks">
        <li>You earn {rules.percent}% of a company’s <strong>first</strong> monthly plan payment. Later months, credit packs, campaigns and direct offers do not earn a commission.</li>
        <li>Your link remembers a visitor for 30 days. Share it where you can say honestly that you are an affiliate.</li>
        <li>A commission is held for {rules.hold_days} days in case of a refund, then it is ready for payout.</li>
        <li>You cannot earn from your own company or a company you control.</li>
        <li>Do not promise results we have not promised, and do not buy search ads on our name. The terms have the full list.</li>
      </ul>
    </Card>
  );
}

export default function AffiliatePortal() {
  const [page] = useRoute();
  const q = useData('/affiliate');
  const a = q.data?.affiliate;
  const rules = q.data?.rules;
  const live = a?.status === 'approved';
  const groups: [string, NavItem[]][] = [['', [
    { id: 'home', label: 'Overview', icon: 'home' },
    ...(live ? [{ id: 'payouts', label: 'Payouts', icon: 'money' }] : []),
    { id: 'help', label: 'How it works', icon: 'help' },
  ]]];
  const waiting = a?.status === 'pending';
  const screens: Record<string, [string, string, React.ReactNode]> = {
    home: ['Overview', 'Your link, visits and earnings.', <Load key="home" q={q}>{() => (
      live ? <Home a={a} rules={rules} />
        : waiting ? <Card title="Application received" help="We read every application. You will see the answer here and in your notifications."><p className="quiet">Sent on {day(a.created_at)}.</p></Card>
          : a?.status === 'suspended' ? <p className="note bad">Your affiliate link is switched off{a.status_note ? `: ${a.status_note}` : '.'} Contact us if you think this is a mistake.</p>
            : <Apply rules={rules} existing={a} reload={q.reload} />
    )}</Load>],
    payouts: ['Payouts', 'Where we pay you, and what we paid.', <Load key="payouts" q={q}>{() => (live ? <Payouts a={a} rules={rules} reload={q.reload} /> : null)}</Load>],
    help: ['How it works', 'What earns a commission.', <Load key="help" q={q}>{() => <Rules rules={rules} />}</Load>],
  };
  const [title, help, screen] = screens[page] ?? screens.home;
  return <Shell tag="Affiliate" path="/affiliate" groups={groups} page={screens[page] ? page : 'home'} title={title} help={help}>{screen}</Shell>;
}
