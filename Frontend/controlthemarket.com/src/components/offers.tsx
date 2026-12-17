'use client';
// Direct offers: a brand sends one creator a fixed-fee job. Both sides see the creator's fee,
// the fee on top, and what the brand pays. Used by the creator, brand and admin screens.
import { useState } from 'react';
import { api, useData } from '@/lib/client';
import { count, day, PLATFORM_NAMES, rupees } from '@/lib/site';
import { Act, Form, Load, Table } from './ui';
import { Badge, Card, go, two } from './kit';

type Role = 'creator' | 'brand' | 'admin';
const changed = () => window.dispatchEvent(new Event('ctm:changed'));

export const OFFER_WORDS: Record<string, string> = {
  sent: 'Waiting for the creator', countered: 'Creator asked for a new fee', accepted: 'Agreed, waiting for payment', paid: 'Paid, creator is making the post',
  delivered: 'Post sent, waiting for the brand', changes: 'Brand asked for a change', approved: 'Approved, waiting for payout', completed: 'Complete',
  declined: 'Declined', withdrawn: 'Withdrawn', cancelled: 'Cancelled', expired: 'Expired',
};
const TONE: Record<string, string> = { completed: 'approved', paid: 'paid', accepted: 'accepted', declined: 'rejected', withdrawn: 'rejected', cancelled: 'cancelled', expired: 'rejected', approved: 'approved' };
export const offerStatus = (o: any) => (o.expired ? 'expired' : o.status);
const StatusBadge = ({ o }: { o: any }) => <Badge status={TONE[offerStatus(o)] ?? 'pending'} label={OFFER_WORDS[offerStatus(o)]} />;

/** The three numbers, the same on both sides. */
export function Money({ o, counter = false }: { o: any; counter?: boolean }) {
  const fee = counter ? o.counter_fee_paise : o.fee_paise;
  const ours = counter ? o.counter_platform_fee_paise : o.platform_fee_paise;
  const total = counter ? o.counter_total_paise : o.total_paise;
  return (
    <dl className="facts">
      <div><dt>Creator fee</dt><dd>{rupees(fee)}</dd></div>
      <div><dt>Control The Market fee ({Number(o.platform_fee_bps) / 100}%)</dt><dd>{rupees(ours)}</dd></div>
      <div><dt>Brand pays</dt><dd><strong>{rupees(total)}</strong></dd></div>
    </dl>
  );
}

export function OfferTable({ role, rows }: { role: Role; rows: any[] }) {
  return (
    <Table rows={rows} empty={role === 'creator' ? 'No offers yet. Turn on “Let brands find me” in Offers to get them.' : 'No offers yet.'} columns={[
      ['Offer', (o) => two(o.title, role === 'creator' ? o.brand : `@${o.handle}`)],
      ['Platform', (o) => PLATFORM_NAMES[o.platform] ?? o.platform],
      [role === 'creator' ? 'You earn' : 'Brand pays', (o) => rupees(role === 'creator' ? o.fee_paise : o.total_paise)],
      ['Status', (o) => <StatusBadge o={o} />],
      ['', (o) => <button className="btn small" onClick={() => go(`${role === 'admin' ? 'offers' : 'offers'}/${o.id}`)}>Open</button>],
    ]} />
  );
}

function History({ events }: { events: any[] }) {
  const words: Record<string, string> = {
    sent: 'Offer sent', counter: 'Creator asked for a new fee', accept: 'Creator accepted', accept_counter: 'Brand agreed to the new fee', decline: 'Creator declined',
    decline_counter: 'Brand kept the first fee, offer closed', withdraw: 'Brand withdrew the offer', paid: 'Payment received', delivered: 'Post sent', changes: 'Brand asked for a change',
    approve: 'Brand approved the post', payout_prepared: 'Payout prepared', completed: 'Creator paid, offer complete', cancelled: 'Cancelled by Control The Market', auto_approved: 'Approved automatically, the brand did not answer in time',
  };
  return (
    <ol className="timeline">
      {events.map((e) => (
        <li key={e.id}><strong>{words[e.kind] ?? e.kind}</strong>{e.amount_paise ? ` · ${rupees(e.amount_paise)}` : ''}<span className="sub"> {day(e.created_at)}{e.note ? ` · ${e.note}` : ''}</span></li>
      ))}
    </ol>
  );
}

function Counter({ id, o, done }: { id: number; o: any; done: () => void }) {
  return (
    <Form submit="Ask for this fee" fields={[
      { name: 'fee_paise', label: 'Your fee in rupees', type: 'money', required: true, hint: `The brand offered ${rupees(o.fee_paise)}. You can ask once.` },
      { name: 'note', label: 'Why (optional)', type: 'textarea' },
    ]} onSubmit={async (v) => { await api(`/creator/offers/${id}/respond`, { action: 'counter', ...v }); done(); }} />
  );
}

function Deliver({ id, o, done }: { id: number; o: any; done: () => void }) {
  return (
    <Form submit="Send the post" fields={[{ name: 'url', label: `Link to your ${PLATFORM_NAMES[o.platform] ?? ''} post`, type: 'url', required: true, hint: `Use ${o.disclosure_tag} on the post. It must be from your connected ${PLATFORM_NAMES[o.platform] ?? ''} account.` }]}
      onSubmit={async (v) => { await api(`/creator/offers/${id}/deliver`, v); done(); }} />
  );
}

export function OfferView({ role, id }: { role: Role; id: number }) {
  const base = role === 'admin' ? '/admin/offers' : `/${role}/offers`;
  const q = useData<any>(`${base}/${id}`);
  const [counter, setCounter] = useState(false);
  const [asking, setAsking] = useState(false);
  const card = useData<any>('/public/plans').data?.card_payments === true;
  return (
    <Load q={q}>{(o) => {
      const done = () => { q.reload(); changed(); };
      const reply = (action: string, note?: string) => () => api(`${base}/${id}/respond`, { action, note });
      const open = !o.expired && ['sent', 'countered'].includes(o.status);
      return (
        <>
          <p><button className="btn small" onClick={() => go('offers')}>← All offers</button></p>
          <Card title={o.title} help={role === 'creator' ? `From ${o.brand}` : `To @${o.handle}`} action={<StatusBadge o={o} />}>
            <p>{o.brief}</p>
            <dl className="facts">
              <div><dt>Platform</dt><dd>{PLATFORM_NAMES[o.platform]}</dd></div>
              <div><dt>What to make</dt><dd>{o.deliverable}</dd></div>
              <div><dt>Tag on the post</dt><dd>{o.disclosure_tag}</dd></div>
              <div><dt>Post by</dt><dd>{day(o.deadline)}</dd></div>
              {open && <div><dt>Answer by</dt><dd>{day(o.expires_at)}</dd></div>}
              {o.delivery_url && <div><dt>Post</dt><dd><a href={o.delivery_url} target="_blank" rel="noreferrer">{o.delivery_url}</a></dd></div>}
            </dl>
          </Card>
          <Card title={o.status === 'countered' ? 'Fee now asked' : 'Money'} help="Both sides see the same numbers.">
            <Money o={o} counter={o.status === 'countered'} />
            {o.status === 'countered' && <p className="sub">First offer was {rupees(o.fee_paise)} for the creator, {rupees(o.total_paise)} for the brand.</p>}
            {role !== 'admin' && o.payout && role === 'creator' && <p className="note">Payout {o.payout.status}: {rupees(o.payout.amount_paise - o.payout.tds_paise)}{o.payout.tds_paise ? ` after ${rupees(o.payout.tds_paise)} tax` : ''}.</p>}
          </Card>

          {role === 'creator' && (
            <Card title="Your move">
              {o.expired && <p className="note">This offer ran out of time. Ask the brand to send it again.</p>}
              {open && o.status === 'sent' && (
                <p>
                  <Act label={`Accept for ${rupees(o.fee_paise)}`} kind="primary" run={() => api(`${base}/${id}/respond`, { action: 'accept' })} then={done} />
                  <Act label="Decline" kind="danger" confirm="Decline this offer?" run={() => api(`${base}/${id}/respond`, { action: 'decline' })} then={done} />
                  <button className="btn small" onClick={() => setCounter(!counter)}>Ask for a different fee</button>
                </p>
              )}
              {counter && o.status === 'sent' && <Counter id={id} o={o} done={done} />}
              {o.status === 'countered' && <p className="quiet">Waiting for the brand to answer your fee.</p>}
              {o.status === 'accepted' && <p className="quiet">The brand pays Control The Market first. We tell you when you can start.</p>}
              {['paid', 'changes'].includes(o.status) && <Deliver id={id} o={o} done={done} />}
              {o.status === 'delivered' && <p className="quiet">The brand is checking your post.</p>}
              {o.status === 'approved' && <p className="quiet">Approved. Your payout is being prepared.</p>}
              {['completed', 'declined', 'withdrawn', 'cancelled'].includes(o.status) && <p className="quiet">Nothing more to do.</p>}
            </Card>
          )}

          {role === 'brand' && (
            <Card title="Your move">
              {o.status === 'sent' && !o.expired && <p><Act label="Withdraw offer" kind="danger" confirm="Withdraw this offer?" run={reply('withdraw')} then={done} /></p>}
              {o.status === 'countered' && !o.expired && (
                <p>
                  <Act label={`Agree to ${rupees(o.counter_total_paise)}`} kind="primary" run={reply('accept_counter')} then={done} />
                  <Act label="Keep my first fee, close the offer" kind="danger" confirm="Close this offer?" run={reply('decline_counter')} then={done} />
                </p>
              )}
              {o.status === 'accepted' && (
                <>
                  <p><strong>Pay {rupees(o.total_paise)} to Control The Market.</strong></p>
                  {card && <p><Act label={`Pay ${rupees(o.total_paise)} by card`} kind="primary" run={async () => { window.location.href = (await api(`${base}/${id}/pay`, {})).url; }} /></p>}
                  <p>{card ? 'Or pay' : 'Pay'} by bank transfer: write to support@baalvion.com with the offer title and we send the bank details. We tell the creator to start when the payment is recorded.</p>
                </>
              )}
              {o.status === 'paid' && <p className="quiet">Paid. The creator is making the post.</p>}
              {o.status === 'delivered' && (
                <>
                  <p>Check the post, then approve it or ask for a change. If you do not answer in 5 days, it counts as approved and the creator is paid.</p>
                  <p>
                    <Act label="Approve the post" kind="primary" confirm="Approve this post? The creator is paid after this." run={reply('approve')} then={done} />
                    <button className="btn small" onClick={() => setAsking(!asking)}>Ask for a change</button>
                  </p>
                  {asking && <Form submit="Send" fields={[{ name: 'note', label: 'What should change?', type: 'textarea', required: true }]}
                    onSubmit={async (v) => { await api(`${base}/${id}/respond`, { action: 'changes', note: v.note }); done(); }} />}
                </>
              )}
              {o.status === 'changes' && <p className="quiet">The creator is changing the post.</p>}
              {o.status === 'approved' && <p className="quiet">Approved. We are paying the creator.</p>}
              {['completed', 'declined', 'withdrawn', 'cancelled'].includes(o.status) && <p className="quiet">Nothing more to do.</p>}
              {o.expired && <p className="note">This offer ran out of time. Send a new one from Find creators.</p>}
            </Card>
          )}

          {role === 'admin' && <StaffActions o={o} done={done} />}
          <Card title="History"><History events={o.events} /></Card>
        </>
      );
    }}</Load>
  );
}

function StaffActions({ o, done }: { o: any; done: () => void }) {
  const refunds = o.payments.filter((p: any) => p.kind === 'refund');
  const canCancel = !['declined', 'withdrawn', 'cancelled', 'completed'].includes(o.status);
  return (
    <Card title="For staff" help="Money moves only here.">
      {o.status === 'accepted' && (
        <Form submit="Record payment" fields={[
          { name: 'amount_paise', label: 'Amount received in rupees', type: 'money', required: true, hint: `Must be exactly ${rupees(o.total_paise)}.` },
          { name: 'method', label: 'How it came', type: 'select', options: [['bank', 'Bank transfer'], ['upi', 'UPI'], ['cheque', 'Cheque'], ['gateway', 'Online gateway']] },
          { name: 'reference', label: 'Bank or UPI reference', required: true },
        ]} onSubmit={async (v) => { await api(`/admin/offers/${o.id}/payment`, { method: 'bank', ...v }); done(); }} />
      )}
      {o.status === 'approved' && !o.payout && <p><Act label="Prepare the creator payout" kind="primary" run={() => api(`/admin/offers/${o.id}/payout`, {})} then={done} /> <span className="sub">A second person approves it in Payments.</span></p>}
      {o.payout && <p>Payout {o.payout.status}: {rupees(o.payout.amount_paise)} <button className="btn small" onClick={() => go('money')}>Open Payments</button></p>}
      {o.payments.length > 0 && (
        <Table rows={o.payments} empty="" columns={[
          ['Money', (p) => (p.kind === 'refund' ? 'Refund to brand' : 'Received')], ['Amount', (p) => rupees(p.amount_paise)], ['Reference', (p) => p.reference ?? '—'], ['Date', (p) => day(p.created_at)],
          ['Status', (p) => p.status],
          ['', (p) => (p.kind === 'refund' && p.status === 'pending' && (
            <><Act label="Approve refund" kind="primary" run={() => api(`/admin/offers/refunds/${p.id}`, { decision: 'approve' })} then={done} />
              <Act label="Reject" kind="danger" run={() => api(`/admin/offers/refunds/${p.id}`, { decision: 'reject' })} then={done} /></>))],
        ]} />
      )}
      {refunds.length > 0 && <p className="sub">A refund needs a second person to approve it.</p>}
      {canCancel && <p><Act label="Cancel this offer" kind="danger" confirm="Cancel this offer? If the brand paid, a refund is prepared." run={() => api(`/admin/offers/${o.id}/cancel`, {})} then={done} /></p>}
    </Card>
  );
}

/** All offers for one side, or one offer when the address names it. */
export function OffersScreen({ role, part, intro }: { role: Role; part: string; intro?: React.ReactNode }) {
  const base = role === 'admin' ? '/admin/offers' : `/${role}/offers`;
  const q = useData<any[]>(base);
  if (part) return <OfferView role={role} id={Number(part)} />;
  return (
    <>
      {intro}
      <Card title="Offers"><Load q={q}>{(rows) => <OfferTable role={role} rows={rows} />}</Load></Card>
    </>
  );
}

/** Creator: say yes to being found, and what to show. */
export function OpenToOffers({ profile }: { profile: any }) {
  const [on, setOn] = useState(Boolean(profile.open_to_offers));
  return (
    <Card title="Let brands find me" help="Brands can see your handle, country, language, categories, verified accounts and verified views. They cannot see your email or phone.">
      <Form submit="Save" done="Saved." fields={[
        { name: 'open', label: 'Brands can send me offers', type: 'check', value: on },
        { name: 'bio', label: 'What you make and who watches (shown to brands)', type: 'textarea', value: profile.offer_bio, hint: 'Up to 300 letters. You need one verified social account first.' },
      ]} onSubmit={async (v) => { await api('/creator/offers/profile', { open: Boolean(v.open), bio: v.bio ?? '' }, 'PUT'); setOn(Boolean(v.open)); changed(); }} />
    </Card>
  );
}

/** Brand: find creators who said yes and send one an offer. */
export function FindCreators({ owner }: { owner: boolean }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const q = useData<any>(`/brand/creators${query ? `?${query}` : ''}`);
  const [pick, setPick] = useState<any>();
  return (
    <>
      <Card title="Find creators" help="These creators said they want offers. The fee on top is added to the creator's fee, and you see both before you send.">
        <form className="filters" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setFilters(Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v).trim()]))); }}>
          <label>Name or handle<input name="find" defaultValue={filters.find} /></label>
          <label>Platform<select name="platform" defaultValue={filters.platform}><option value="">Any</option>{Object.entries(PLATFORM_NAMES).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
          <label>Category<select name="category" defaultValue={filters.category}><option value="">Any</option>{['Fashion', 'Beauty', 'Food', 'Electronics', 'Lifestyle', 'Home', 'Gaming', 'Education'].map((c) => <option key={c}>{c}</option>)}</select></label>
          <button className="btn small primary">Search</button>
        </form>
        <Load q={q}>{(d) => (
          <Table rows={d.creators.map((c: any) => ({ ...c, id: c.handle }))} empty="No creators match yet. Creators appear here after they turn on “Let brands find me”." columns={[
            ['Creator', (c) => two(c.display_name, `@${c.handle}`)],
            ['Where', (c) => `${c.country} · ${c.language}`],
            ['Accounts', (c) => c.accounts.map((a: any) => PLATFORM_NAMES[a.platform]).join(', ')],
            ['Verified views', (c) => count(Number(c.verified_views))],
            ['About', (c) => c.offer_bio || '—'],
            ['', (c) => owner && <button className="btn small primary" onClick={() => { setPick({ ...c, fee: d.fee_percent }); window.scrollTo(0, document.body.scrollHeight); }}>Send offer</button>],
          ]} />
        )}</Load>
        {!owner && <p className="note">Only the company owner can send offers.</p>}
      </Card>
      {pick && <SendOffer key={pick.handle} creator={pick} onClose={() => setPick(undefined)} />}
    </>
  );
}

function SendOffer({ creator, onClose }: { creator: any; onClose: () => void }) {
  const [fee, setFee] = useState(0);
  const percent = Number(creator.fee);
  const ours = Math.round((fee * percent) / 100);
  const platforms = creator.accounts.map((a: any) => a.platform);
  return (
    <div onChange={(e) => { const t = e.target as HTMLInputElement; if (t.name === 'fee') setFee(Math.round(Number(t.value) * 100)); }}>
    <Card title={`Offer to @${creator.handle}`} help="They can accept, decline or ask for another fee once. You pay Control The Market only after they accept.">
      <Form submit="Send offer" fields={[
        { name: 'title', label: 'Offer title', required: true },
        { name: 'brief', label: 'What the creator should do', type: 'textarea', required: true, hint: 'At least 20 letters.' },
        { name: 'platform', label: 'Platform', type: 'select', options: platforms.map((p: string) => [p, PLATFORM_NAMES[p]] as [string, string]) },
        { name: 'deliverable', label: 'What to make', required: true, hint: 'For example: one video of 30 to 60 seconds.' },
        { name: 'disclosure_tag', label: 'Tag the post must carry', type: 'select', options: ['#Ad', '#Sponsored', 'Paid partnership'] },
        { name: 'deadline', label: 'Post by', type: 'date', required: true, hint: 'At least 2 days from today.' },
        { name: 'fee', label: 'Creator fee in rupees', type: 'money', required: true, hint: 'Between Rs 1,000 and Rs 1 crore.' },
      ]} onSubmit={async (v) => {
        const { fee: paise, ...rest } = v;
        const sent = await api('/brand/offers', { ...rest, handle: creator.handle, fee_paise: paise, deadline: new Date(`${rest.deadline}T23:59:00`).toISOString() });
        changed(); go(`offers/${sent.id}`);
      }}>
        {fee >= 100000 && <dl className="facts"><div><dt>Creator fee</dt><dd>{rupees(fee)}</dd></div><div><dt>Control The Market fee ({percent}%)</dt><dd>{rupees(ours)}</dd></div><div><dt>You pay</dt><dd><strong>{rupees(fee + ours)}</strong></dd></div></dl>}
      </Form>
      <p><button className="btn small" onClick={onClose}>Close</button></p>
    </Card>
    </div>
  );
}
