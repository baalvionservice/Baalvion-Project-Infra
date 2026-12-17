'use client';
import { useEffect, useState } from 'react';
import { api, auth, useData } from '@/lib/client';
import { link, List, words } from './List';
import { BrandDecision, CompanyPage, CreatorPage, Enquiries, Staff } from './People';
import { count, day, PLATFORM_NAMES, price, rupees } from '@/lib/site';
import { Act, Form, Invoices, Load, Notifications, Table, VersionMaker, versionLook, VideoFile } from '@/components/ui';
import { Badge, Card, go, many, NavItem, PlatformBars, Segments, Shell, Stats, Step, Todos, two, useLive, useRoute } from '@/components/kit';
import { OffersScreen } from '@/components/offers';

type Reload = () => void;

const post = (path: string, body: object) => () => api(`/admin${path}`, body);
/** Asks for a line of text before sending; cancelling sends nothing. */
const ask = (question: string, send: (answer: string) => Promise<unknown>) => async () => {
  const answer = window.prompt(question);
  if (answer) await send(answer.trim());
};

const STAGE: Record<string, string> = {
  draft: 'Draft', review: 'Needs a price', priced: 'Waiting for brand', funded: 'Paid, ready to start', active: 'Running', paused: 'Paused',
  capped: 'Reward pool used up', completed: 'Completed', reconciled: 'Reconciled', settled: 'Settled', rejected: 'Refused', cancelled: 'Cancelled',
};
const Stage = ({ c }: { c: any }) => <Badge status={c.status} label={c.status === 'priced' && c.brand_approved_at ? 'Waiting for payment' : STAGE[c.status]} />;
const nextStep = (c: any) => ({
  draft: 'The brand has not sent this yet.',
  review: 'Watch the video, then send the brand a price.',
  priced: c.brand_approved_at ? 'The brand approved. Record the money under Money when it arrives.' : 'Waiting for the brand to approve the price.',
  funded: 'Start the campaign.',
  active: 'Approve versions, publish them, and confirm views as they come in.',
  paused: 'Start it again, or complete it.',
  capped: 'The reward pool is used up. Complete the campaign.',
  completed: 'Confirm the last views and answer disputes, then reconcile.',
  reconciled: 'Settle the campaign.',
  settled: 'Finished.',
  rejected: 'Refused. Nothing more to do.',
  cancelled: 'Cancelled. Nothing more to do.',
} as Record<string, string>)[c.status];
/** What staff can do from each stage: action, button text and how it looks. */
const MOVES: Record<string, [string, string, ('primary' | 'danger')?][]> = {
  draft: [['cancel', 'Cancel campaign', 'danger']], review: [['cancel', 'Cancel campaign', 'danger']], priced: [['cancel', 'Cancel campaign', 'danger']],
  funded: [['activate', 'Start campaign', 'primary']], active: [['pause', 'Pause'], ['complete', 'Complete', 'primary']],
  paused: [['activate', 'Start again', 'primary'], ['complete', 'Complete']], capped: [['activate', 'Start again'], ['complete', 'Complete', 'primary']],
  completed: [['reconcile', 'Reconcile', 'primary']], reconciled: [['settle', 'Settle', 'primary']],
};
const poolBar = (c: any) => (
  <>
    <div className="bar" aria-hidden="true"><i style={{ width: `${c.creator_pool_paise ? Math.min(100, (c.accrued_paise * 100) / c.creator_pool_paise) : 0}%` }} /></div>
    <div className="sub">{c.creator_pool_paise ? `${rupees(c.accrued_paise)} of ${rupees(c.creator_pool_paise)}` : 'No price yet'}</div>
  </>
);

const details = (detail: Record<string, unknown> | null) => Object.entries(detail ?? {})
  .map(([k, v]) => (k === 'rate_paise_per_million' ? `Rate per 10,00,000 views: ${rupees(Number(v))}` : k.endsWith('_paise') ? `${words(k.slice(0, -6))}: ${rupees(Number(v))}` : `${words(k)}: ${v}`)).join(' · ');

/* ---------- Home ---------- */

const TODO: [string, string, string, string][] = [
  ['campaigns_to_price', 'campaigns', 'Videos waiting for a price', 'Watch each video and send the brand a price.'],
  ['posts_to_review', 'review/posts', 'Creator posts to approve', 'Check the video and its advertising label.'],
  ['views_to_verify', 'review/views', 'View counts to confirm', 'Only confirmed views earn a reward.'],
  ['unusual_views', 'review/unusual', 'Unusual views to check', 'Their reward is held until you decide.'],
  ['applications', 'review/applications', 'Creators asking to join', 'Accept or decline them.'],
  ['open_disputes', 'review/disputes', 'Open disputes', 'A creator is waiting for your answer.'],
  ['offers_to_pay', 'offers', 'Direct offers waiting for money', 'A brand agreed to pay. Record the payment when it arrives.'],
  ['offers_to_payout', 'offers', 'Direct offers ready for payout', 'The brand approved the post. Prepare the creator payout.'],
  ['kyc_to_check', 'people/creators', 'Payout details to check', 'A creator cannot be paid until this is done.'],
  ['accounts_to_check', 'people/accounts', 'Social accounts to check', 'Look for the code in the profile bio.'],
  ['brands_to_check', 'people/companies', 'Companies to verify', 'A campaign cannot start before this.'],
  ['new_enquiries', 'enquiries', 'New enquiries', 'People who wrote through the contact form.'],
];

function ViewTotals() {
  const q = useData('/admin/reach');
  return (
    <Card title="Views by platform" help="Reported is what the platform says. Checked is what your team confirmed.">
      <Load q={q}>{(r) => <PlatformBars reach={r} />}</Load>
      <p className="buttons">
        <Act label="Read view counts from platforms" run={async () => { const r = await api('/admin/views/sync', {}); window.alert(`${r.recorded} new counts from ${r.posts} posts. ${r.failed.length} accounts failed.`); }} then={q.reload} />
        <Act label="Confirm all platform counts" confirm="Confirm every waiting count that was read from a platform? Confirmed views earn rewards." run={async () => { const r = await api('/admin/views/verify-platform', {}); window.alert(`${r.verified} confirmed, ${r.failed.length} could not be.`); }} then={q.reload} />
      </p>
    </Card>
  );
}

function Switches() {
  const q = useData('/admin/settings');
  return (
    <Card title="Switched on" help="Parts that are off still need keys or company details.">
      <Load q={q}>{(s) => (
        <>
          <ul className="switches">
            {([['Email notices', s.email], ['Tax invoices', s.invoices], ['Gateway payouts', s.gateway_payouts], ['AI suggested lines', s.suggestions],
              [s.tax_percent ? `Tax held from payouts (${s.tax_percent}%)` : 'Tax held from payouts', s.tax_percent],
              [s.media_keep_days ? `Delete old videos (after ${s.media_keep_days} days)` : 'Delete old videos', s.media_keep_days]] as [string, unknown][])
              .map(([label, on]) => <li key={label} className={on ? 'on' : ''}><span>{label}</span><em>{on ? 'On' : 'Off'}</em></li>)}
          </ul>
          {s.media_keep_days > 0 && <p><Act label="Remove old videos now" kind="danger" confirm="Delete the video files of campaigns closed long ago? This cannot be undone." run={async () => { const r = await api('/admin/media/cleanup', {}); window.alert(`${r.removed} files removed.`); }} /></p>}
        </>
      )}</Load>
    </Card>
  );
}

function Home({ overview }: { overview: { data?: any; error?: string; reload: Reload } }) {
  const reach = useData('/admin/reach');
  const campaigns = useData('/admin/list/campaigns');
  return (
    <Load q={overview}>{({ money: m, work: w }) => {
      const todo = TODO.filter(([key]) => w[key] > 0);
      const stats: [string, string, string][] = [
        ['Checked views', reach.data ? count(reach.data.verified) : '…', reach.data ? `${count(reach.data.reported)} reported by platforms` : ''],
        ...(m ? [
          ['Cash collected', rupees(m.cash_collected_paise), `${rupees(m.refunds_paise)} refunded`],
          ['Owed to creators', rupees(m.reward_liability_paise), `${rupees(m.payouts_paid_paise)} already paid`],
        ] as [string, string, string][] : []),
        ['Running campaigns', count(w.active_campaigns), `${many(w.creators, 'creator')} · ${many(w.brands, 'verified brand')}`],
      ];
      return (
        <>
          <Notifications />
          <Stats items={stats} />
          <Todos items={todo.map(([key, to, label, help]) => ({ key, to, label, help, n: w[key] }))} />
          <div className="two">
            <div>
              <Card title="Latest campaigns" action={<button className="btn small" onClick={() => go('campaigns')}>See all</button>}>
                <Load q={campaigns}>{(rows) => <Table rows={rows.filter((c: any) => !['settled', 'cancelled', 'rejected'].includes(c.status)).slice(0, 5)} empty="No open campaigns." columns={[
                  ['Campaign', (c) => <button className="name" onClick={() => go(`campaigns/${c.id}`)}>{two(c.title, c.brand)}</button>],
                  ['Stage', (c) => <Stage c={c} />], ['Reward pool used', poolBar],
                ]} />}</Load>
              </Card>
              <ViewTotals />
            </div>
            <div>
              {m && (
                <Card title="Money" help="Before tax and company overhead. Not accounting statements.">
                  <dl className="lines">
                    {([['Bookings (approved prices)', m.bookings_paise], ['Cash collected', m.cash_collected_paise], ['Refunds', m.refunds_paise], ['Owed to creators', m.reward_liability_paise],
                      ['Reserved pool, not yet earned', m.unearned_pool_paise], ['Paid to creators', m.payouts_paid_paise], ['Tax held from creators', m.tax_deducted_paise],
                      ['Fees on finished campaigns', m.earned_fees_paise], ['Recorded costs', m.recorded_costs_paise], ['Contribution (fees less costs)', m.contribution_paise]] as [string, number][])
                      .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{rupees(value)}</dd></div>)}
                  </dl>
                </Card>
              )}
              <Switches />
            </div>
          </div>
        </>
      );
    }}</Load>
  );
}

/* ---------- Campaigns ---------- */

const FILTERS: [string, string, string[] | null][] = [
  ['all', 'All', null], ['price', 'Needs a price', ['review']], ['brand', 'With the brand', ['draft', 'priced']],
  ['running', 'Running', ['funded', 'active', 'paused', 'capped']], ['done', 'Finished', ['completed', 'reconciled', 'settled', 'rejected', 'cancelled']],
];

function Campaigns() {
  const q = useData('/admin/list/campaigns');
  const [filter, setFilter] = useState('all');
  const [find, setFind] = useState('');
  return (
    <Load q={q}>{(all: any[]) => {
      const inStage = (states: string[] | null) => all.filter((c) => !states || states.includes(c.status));
      const rows = inStage(FILTERS.find(([id]) => id === filter)![2]).filter((c) => `${c.title} ${c.brand}`.toLowerCase().includes(find.trim().toLowerCase()));
      return (
        <>
          <Segments value={filter} onChange={setFilter} options={FILTERS.map(([id, label, states]) => ({ id, label, waiting: inStage(states).length }))} />
          <Card title="Campaigns" action={<input type="search" className="find" placeholder="Search campaign or brand" aria-label="Search campaigns" value={find} onChange={(e) => setFind(e.target.value)} />}>
            <Table rows={rows} empty="No campaigns here." columns={[
              ['Campaign', (c) => two(c.title, `${c.brand} · ${c.brand_status}`)],
              ['Stage', (c) => <Stage c={c} />],
              ['Dates', (c) => two(day(c.starts_at), `to ${day(c.ends_at)}`)],
              ['Received', (c) => rupees(c.funded_paise)],
              ['Reward pool used', poolBar],
              ['', (c) => <button className="btn small primary" onClick={() => go(`campaigns/${c.id}`)}>Open</button>],
            ]} />
          </Card>
        </>
      );
    }}</Load>
  );
}

/** Everything about one submitted video, in the order staff do it. */
function Videos({ c }: { c: any }) {
  const q = useData(`/admin/campaigns/${c.id}/videos`);
  const publish = useData(`/admin/campaigns/${c.id}/publish`);
  const working = q.data?.versions.some((v: any) => v.status === 'queued' || v.status === 'rendering');
  const posting = publish.data && (publish.data.jobs.queued || publish.data.jobs.posting);
  const reloadVideos = q.reload;
  const reloadPublish = publish.reload;
  useEffect(() => {
    if (!working && !posting) return;
    const timer = setInterval(() => { reloadVideos(); reloadPublish(); }, 4000);
    return () => clearInterval(timer);
  }, [working, posting, reloadVideos, reloadPublish]);
  const both = () => { q.reload(); publish.reload(); };
  return (
    <Load q={q}>{(d) => {
      const waiting = d.versions.filter((v: any) => v.status === 'ready' && v.review === 'pending').map((v: any) => v.id);
      return (
        <>
          <Step n={1} title="Watch the video">
            {d.videos.length === 0 && <p className="quiet">No video has been uploaded for this campaign.</p>}
            <div className="videos">
              {d.videos.map((x: any) => (
                <div key={x.id}>
                  <div style={{ marginBottom: 8 }}>{two(x.original_name, `${Math.round(x.duration_seconds)} seconds · sent ${day(x.created_at)}${x.ai_content ? ' · AI-generated content' : ''}${x.rights_confirmed_at ? ' · ownership confirmed' : ''}`)}</div>
                  <VideoFile id={x.id} source />
                </div>
              ))}
            </div>
          </Step>
          {d.videos.length > 0 && (
            <Step n={2} title="Make versions" help="Every opening line, look and shape makes one version.">
              <VersionMaker videos={d.videos} styles={d.styles} max={d.max_versions} done={both} send={(video, input) => api(`/admin/campaigns/${c.id}/videos/${video}/versions`, input)}
                suggest={d.suggestions ? () => api(`/admin/campaigns/${c.id}/suggest`, {}) : undefined} />
            </Step>
          )}
          <Step n={3} title="Check and approve" help="Only approved versions can be posted.">
            {waiting.length > 0 && <p><Act label={`Approve all ${waiting.length} ready versions`} kind="primary" run={post(`/campaigns/${c.id}/versions/review`, { ids: waiting.slice(0, 1000), decision: 'approved' })} then={both} /></p>}
            <Table rows={d.versions} empty="No versions yet." columns={[
              ['Version', (v) => two(v.hook, `${versionLook(d.styles, v)}${v.caption ? ` · ${v.caption}` : ''}`)],
              ['Video', (v) => (v.removed ? <span className="quiet">Removed</span> : v.status === 'ready' ? <VideoFile id={v.id} /> : v.status === 'failed' ? <span className="quiet">Failed: {v.error}</span> : 'Being made…')],
              ['Review', (v) => (v.status === 'ready' ? <Badge status={v.review} /> : '')],
              ['Creator', (v) => (v.post_url ? <a href={v.post_url} target="_blank" rel="noreferrer">{v.held_by}: posted</a> : v.held_by ?? '')],
            ]} />
          </Step>
          <Step n={4} title="Publish to creator accounts" help="One post per account per campaign. TikTok creators post their own.">
            <Load q={publish}>{(p) => (
              <>
                {p.platforms.length === 0 && <p className="note warn">Automatic posting is not set up yet for this campaign’s platforms. It needs each platform’s keys and approval.</p>}
                <p><strong>{count(p.waiting_accounts)}</strong> accounts gave permission and are waiting. <strong>{count(p.ready_videos)}</strong> approved videos are free.</p>
                <p className="sub">Posted {count(p.jobs.done ?? 0)} · waiting {count((p.jobs.queued ?? 0) + (p.jobs.posting ?? 0))} · failed {count(p.jobs.failed ?? 0)}</p>
                <p><Act label="Publish now" kind="primary" disabled={!p.platforms.length || !Math.min(p.waiting_accounts, p.ready_videos)} confirm={`Post to up to ${Math.min(p.waiting_accounts, p.ready_videos)} creator accounts now? This is public.`}
                  run={async () => { const r = await api(`/admin/campaigns/${c.id}/publish`, {}); if (r.without_video) window.alert(`${r.queued} queued. ${r.without_video} accounts need more approved versions.`); }} then={both} /></p>
                {p.failures.length > 0 && <Table rows={p.failures} empty="" columns={[['Creator', (f) => f.handle], ['Platform', (f) => PLATFORM_NAMES[f.platform]], ['Why it failed', (f) => f.error]]} />}
              </>
            )}</Load>
          </Step>
        </>
      );
    }}</Load>
  );
}

function PriceForm({ c, done }: { c: any; done: Reload }) {
  return (
    <Card title="Send a price" help={`The brand’s budget is ${rupees(c.requested_budget_paise)}. The amounts below are a starting split you can change.`}>
      <Form submit="Send price to brand" done="Sent." onSubmit={async (v) => { await api(`/admin/campaigns/${c.id}/price`, v); done(); }} fields={[
        { name: 'creator_pool_paise', label: 'Creator reward pool (₹)', type: 'money', required: true, value: (c.creator_pool_paise || Math.round(c.requested_budget_paise * 0.5)) / 100 },
        { name: 'service_fee_paise', label: 'Service fee (₹)', type: 'money', required: true, value: (c.service_fee_paise || Math.round(c.requested_budget_paise * 0.35)) / 100 },
        { name: 'operations_paise', label: 'Operations, production and payment costs (₹)', type: 'money', required: true, value: (c.operations_paise || Math.round(c.requested_budget_paise * 0.15)) / 100 },
        { name: 'activation_minimum_paise', label: 'Payment needed to start (₹)', type: 'money', hint: 'Leave empty to require the full amount.' },
        { name: 'rate_paise_per_million', label: 'Creator rate per 10,00,000 views (₹)', type: 'money', required: true, value: c.rate_paise_per_million / 100 },
        { name: 'settle_days', label: 'Dispute window in days', type: 'number', required: true, value: c.settle_days },
      ]} />
    </Card>
  );
}

function FundForm({ c, done }: { c: any; done: Reload }) {
  return (
    <div className="two even">
      <Card title="Money received or refunded" help={`Received so far: ${rupees(c.funded_paise)}. A refund needs a second person to approve it.`}>
        <Form submit="Record" done="Recorded." onSubmit={async (v) => { await api(`/admin/campaigns/${c.id}/funds`, v); done(); }} fields={[
          { name: 'kind', label: 'Type', type: 'select', options: [['receipt', 'Money received and cleared'], ['refund', 'Refund to the brand']] },
          { name: 'amount_paise', label: 'Amount (₹)', type: 'money', required: true },
          { name: 'method', label: 'Method', type: 'select', options: ['bank', 'upi', 'gateway', 'cheque'] },
          { name: 'reference', label: 'Bank or provider reference', required: true },
        ]} />
      </Card>
      <Card title="Record a cost" help="What this campaign cost you to run.">
        <Form submit="Record cost" done="Recorded." onSubmit={(v) => api(`/admin/campaigns/${c.id}/costs`, v)} fields={[
          { name: 'amount_paise', label: 'Amount (₹)', type: 'money', required: true },
          { name: 'note', label: 'What it was for', required: true },
        ]} />
      </Card>
    </div>
  );
}

function Campaign({ id }: { id: number }) {
  const q = useData('/admin/list/campaigns');
  const [tab, setTab] = useState('videos');
  return (
    <Load q={q}>{(rows: any[]) => {
      const c = rows.find((row) => row.id === id);
      if (!c) return <p className="note">That campaign was not found. <button className="btn small" onClick={() => go('campaigns')}>All campaigns</button></p>;
      const price = c.creator_pool_paise + c.service_fee_paise + c.operations_paise;
      const canPrice = ['review', 'priced'].includes(c.status) && c.funded_paise === 0;
      const canMoney = !['draft', 'review', 'rejected', 'cancelled'].includes(c.status);
      const tabs = [{ id: 'videos', label: 'Video and publishing' }, ...(canPrice ? [{ id: 'price', label: 'Price' }] : []), ...(canMoney ? [{ id: 'money', label: 'Money' }] : [])];
      const shown = tabs.some((t) => t.id === tab) ? tab : 'videos';
      return (
        <>
          <p><button className="back" onClick={() => go('campaigns')}>← All campaigns</button></p>
          <section className="panel">
            <div className="head">
              <div><h2 className="big-title">{c.title}</h2><p>{c.brand} · {c.platforms.map((p: string) => PLATFORM_NAMES[p]).join(', ')} · {day(c.starts_at)} to {day(c.ends_at)} {c.asset_url && link(c.asset_url, 'Assets')}</p></div>
              <Stage c={c} />
            </div>
            <p className="next"><strong>Next step:</strong> {nextStep(c)}</p>
            <dl className="facts-row">
              <div><dt>Brand budget</dt><dd>{rupees(c.requested_budget_paise)}</dd></div>
              <div><dt>Price sent</dt><dd>{price ? rupees(price) : 'Not yet'}</dd></div>
              <div><dt>Received</dt><dd>{rupees(c.funded_paise)}</dd></div>
              <div><dt>Reward pool used</dt><dd>{poolBar(c)}</dd></div>
            </dl>
            <details><summary>What the brand asked for</summary><p style={{ whiteSpace: 'pre-wrap' }}>{c.brief}</p></details>
            <p className="buttons">
              {c.status === 'review' && <button className="btn small primary" onClick={() => setTab('price')}>Set a price</button>}
              {c.status === 'review' && <Act label="Refuse this video" kind="danger" run={ask('Reason shown to the person', (note) => api(`/admin/campaigns/${c.id}/move`, { action: 'reject', note }))} then={q.reload} />}
              {(MOVES[c.status] ?? []).map(([action, label, kind]) => <Act key={action} label={label} kind={kind} confirm={`${label}: "${c.title}"?`} run={post(`/campaigns/${c.id}/move`, { action })} then={q.reload} />)}
            </p>
          </section>
          <Segments value={shown} onChange={setTab} options={tabs} />
          {shown === 'videos' && <Videos c={c} />}
          {shown === 'price' && <PriceForm c={c} done={q.reload} />}
          {shown === 'money' && <FundForm c={c} done={q.reload} />}
        </>
      );
    }}</Load>
  );
}

/* ---------- Review queue ---------- */

const Posts = () => (
  <List name="posts" title="Posts" help="Approve a post only if it follows the brief and shows the advertising label." empty="No posts." columns={(reload) => [
    ['Creator', (p) => two(p.handle, p.campaign)],
    ['Video', (p) => link(p.url, PLATFORM_NAMES[p.platform])], ['Label needed', (p) => p.disclosure_tag], ['Status', (p) => <Badge status={p.status} />],
    ['', (p) => p.status === 'submitted' && <>
      <Act label="Approve" kind="primary" run={post(`/posts/${p.id}`, { status: 'approved' })} then={reload} />
      <Act label="Reject" kind="danger" run={ask('Reason shown to the creator', (note) => api(`/admin/posts/${p.id}`, { status: 'rejected', note }))} then={reload} />
    </>],
  ]} />
);

const ViewReports = () => (
  <List name="views" title="View counts" help="Open the video and compare the number before you confirm it." empty="No view reports." columns={(reload) => [
    ['Creator', (s) => two(s.handle, s.campaign)],
    ['Views', (s) => <strong>{count(s.views)}</strong>],
    ['Proof', (s) => <>{link(s.url, 'Video')} · {s.evidence_url && link(s.evidence_url, 'Screenshot')}</>],
    ['Status', (s) => <Badge status={s.status} />],
    ['', (s) => s.status === 'pending' && <>
      <Act label="Verify" kind="primary" confirm={`Have you checked ${count(s.views)} views on the platform?`} run={post(`/views/${s.id}`, { decision: 'verify' })} then={reload} />
      <Act label="Correct" run={ask('Views shown on the platform now', (n) => api(`/admin/views/${s.id}`, { decision: 'verify', views: Number(n.replace(/,/g, '')) }))} then={reload} />
      <Act label="Refuse" kind="danger" run={ask('Reason shown to the creator', (note) => api(`/admin/views/${s.id}`, { decision: 'reject', note }))} then={reload} />
    </>],
  ]} />
);

const Unusual = () => (
  <List name="flags" title="Unusual views" help="Numbers worth a second look. A flagged post’s reward cannot be paid until you decide." empty="Nothing unusual." columns={(reload) => [
    ['Creator', (f) => two(f.handle, f.campaign)], ['Video', (f) => link(f.url, PLATFORM_NAMES[f.platform])], ['What we noticed', (f) => f.detail], ['Status', (f) => <Badge status={f.status} label={f.status === 'confirmed' ? 'Held' : f.status === 'dismissed' ? 'Looks fine' : 'To check'} />],
    ['', (f) => f.status !== 'dismissed' && <>
      <Act label="Looks fine" kind="primary" run={post(`/flags/${f.id}`, { decision: 'dismiss' })} then={reload} />
      {f.status === 'open' && <Act label="Keep held" kind="danger" confirm="Keep this post’s money held?" run={post(`/flags/${f.id}`, { decision: 'confirm' })} then={reload} />}
    </>],
  ]} />
);

const Applications = () => (
  <List name="applications" title="Creator applications" help="Tick several to decide them together. Search first to narrow by campaign, country or language." empty="No applications."
    bulk={{ waiting: (a) => a.status === 'applied', actions: [
      { label: 'Accept ticked', status: 'accepted', kind: 'primary', ask: (n) => `Accept ${many(n, 'application')}?` },
      { label: 'Decline ticked', status: 'rejected', kind: 'danger', ask: (n) => `Decline ${many(n, 'application')}?` },
    ] }} columns={(reload) => [
    ['Creator', (a) => two(a.handle, `${a.country} · ${a.language}`)], ['Campaign', (a) => a.campaign], ['Status', (a) => <Badge status={a.status} />],
    ['', (a) => a.status === 'applied' && <>
      <Act label="Accept" kind="primary" run={post(`/applications/${a.id}`, { status: 'accepted' })} then={reload} />
      <Act label="Decline" kind="danger" run={post(`/applications/${a.id}`, { status: 'rejected' })} then={reload} />
    </>],
  ]} />
);

const Disputes = () => (
  <List name="disputes" title="Disputes" empty="No disputes." columns={(reload) => [
    ['Creator', (d) => d.handle], ['Video', (d) => link(d.url)], ['Message', (d) => d.message], ['Status', (d) => <Badge status={d.status} />],
    ['', (d) => d.status === 'open' ? <Act label="Answer" kind="primary" run={ask('Your answer to the creator', (resolution) => api(`/admin/disputes/${d.id}`, { resolution }))} then={reload} /> : d.resolution],
  ]} />
);

/** A screen with several lists, one at a time. The address remembers which. */
function Sections({ page, part, sections, work }: { page: string; part: string; sections: [string, string, () => React.ReactNode, string?][]; work?: any }) {
  const current = sections.find(([id]) => id === part) ?? sections.find(([, , , key]) => key && work?.[key] > 0) ?? sections[0];
  const Current = current[2];
  return (
    <>
      <Segments value={current[0]} onChange={(id) => go(`${page}/${id}`)} options={sections.map(([id, label, , key]) => ({ id, label, waiting: key ? work?.[key] : undefined }))} />
      <Current />
    </>
  );
}

const REVIEW: [string, string, () => React.ReactNode, string][] = [
  ['posts', 'Posts', Posts, 'posts_to_review'], ['views', 'View counts', ViewReports, 'views_to_verify'], ['unusual', 'Unusual views', Unusual, 'unusual_views'],
  ['applications', 'Applications', Applications, 'applications'], ['disputes', 'Disputes', Disputes, 'open_disputes'],
];

/* ---------- People ---------- */

const Creators = () => (
  <List name="creators" file="creators" title="Creators" help="Press a name to see everything about that creator." empty="No creators." columns={(reload) => [
    ['Creator', (c) => <button className="name" onClick={() => go(`creator/${c.user_id}`)}>{two(c.handle, c.display_name)}</button>], ['Email', (c) => c.email], ['Country', (c) => c.country], ['Status', (c) => <Badge status={c.status} />],
    ['Payout check', (c) => <Badge status={c.kyc_status} label={({ none: 'Not sent', submitted: 'To check', verified: 'Verified', rejected: 'Refused' } as Record<string, string>)[c.kyc_status]} />],
    ['', (c) => <>
      {c.kyc_status === 'submitted' && <>
        <Act label="View details" run={async () => { const d = await api(`/admin/creators/${c.user_id}/payout-details`); window.alert(Object.entries(d).map(([k, v]) => `${k}: ${v}`).join('\n')); }} />
        <Act label="Approve" kind="primary" run={post(`/creators/${c.user_id}`, { kyc_status: 'verified' })} then={reload} />
        <Act label="Refuse" kind="danger" run={post(`/creators/${c.user_id}`, { kyc_status: 'rejected' })} then={reload} />
      </>}
      <Act label={c.status === 'active' ? 'Suspend' : 'Restore'} kind={c.status === 'active' ? 'danger' : undefined} confirm={`${c.status === 'active' ? 'Suspend' : 'Restore'} ${c.handle}?`} run={post(`/creators/${c.user_id}`, { status: c.status === 'active' ? 'suspended' : 'active' })} then={reload} />
    </>],
  ]} />
);

const Accounts = () => (
  <List name="accounts" title="Social accounts" help="Open each profile and look for the code in its bio. Tick the ones where you saw it, then confirm them together." empty="No accounts."
    bulk={{ waiting: (a) => a.status === 'pending', actions: [
      { label: 'Code found on ticked', status: 'verified', kind: 'primary', ask: (n) => `Did you see the code on every ticked profile? This verifies ${many(n, 'account')}.` },
      { label: 'Refuse ticked', status: 'rejected', kind: 'danger', ask: (n) => `Refuse ${many(n, 'account')}?` },
    ] }} columns={(reload) => [
    ['Creator', (a) => a.handle], ['Platform', (a) => PLATFORM_NAMES[a.platform]], ['Profile', (a) => link(a.url)], ['Code in bio', (a) => <code>{a.check_code}</code>], ['Status', (a) => <Badge status={a.status} />],
    ['', (a) => a.status === 'pending' && <>
      <Act label="Code found" kind="primary" run={post(`/accounts/${a.id}`, { status: 'verified' })} then={reload} />
      <Act label="Refuse" kind="danger" run={post(`/accounts/${a.id}`, { status: 'rejected' })} then={reload} />
    </>],
  ]} />
);

const Companies = () => (
  <List name="brands" file="companies" title="Companies" help="Press a name to see its campaigns, team and payments." empty="No companies." columns={(reload) => [
    ['Brand', (b) => <button className="name" onClick={() => go(`company/${b.id}`)}>{two(b.name, b.legal_name)}</button>], ['Email', (b) => b.contact_email], ['Website', (b) => b.website && link(b.website)], ['Status', (b) => <Badge status={b.status} />],
    ['', (b) => <BrandDecision brand={b} done={reload} />],
  ]} />
);

const PEOPLE: [string, string, () => React.ReactNode, string?][] = [
  ['creators', 'Creators', Creators, 'kyc_to_check'], ['accounts', 'Social accounts', Accounts, 'accounts_to_check'], ['companies', 'Companies', Companies, 'brands_to_check'],
];

/* ---------- Money ---------- */

function Payouts() {
  const settings = useData('/admin/settings');
  const [version, setVersion] = useState(0);
  const all = () => setVersion((v) => v + 1);
  return (
    <div key={version}>
      <List name="balances" title="Waiting to be paid" help="Prepare a payout for a creator’s balance. A second person approves it." empty="Nothing owed." columns={() => [
        ['Creator', (b) => b.handle], ['Not yet paid', (b) => <strong>{rupees(b.unpaid_paise)}</strong>], ['Payout check', (b) => <Badge status={b.kyc_status} />],
        ['', (b) => <Act label="Prepare payout" kind="primary" run={post('/payouts', { creator_id: b.user_id })} then={all} />],
      ]} />
      <List name="payouts" file="payouts" title="Payouts" help={`The person who prepares a payout cannot approve it. ${settings.data?.gateway_payouts ? 'An approved payout can be sent through the gateway, or paid by bank and recorded.' : 'Send the money from the bank yourself, then record the reference.'}`} empty="No payouts." columns={() => [
        ['Creator', (p) => two(p.handle, p.payout_hint)], ['Amount', (p) => rupees(p.amount_paise)], ['Tax held', (p) => rupees(p.tds_paise)], ['To pay', (p) => <strong>{rupees(p.amount_paise - p.tds_paise)}</strong>],
        ['Status', (p) => <><Badge status={p.status} />{p.provider_status && <div className="sub">{p.provider_status}</div>}</>], ['Reference', (p) => p.reference ?? ''],
        ['', (p) => <>
          {settings.data?.gateway_payouts && p.status === 'approved' && <Act label="Send through gateway" kind="primary" confirm={`Send ${rupees(p.amount_paise - p.tds_paise)} to ${p.handle} now?`} run={post(`/payouts/${p.id}/send`, {})} then={all} />}
          {p.status === 'sending' && (p.provider_payout_id
            ? <Act label="Check status" run={post(`/payouts/${p.id}/check`, {})} then={all} />
            : <Act label="Send again" run={post(`/payouts/${p.id}/send`, {})} then={all} />)}
          {p.status === 'prepared' && <Act label="Approve" kind="primary" run={post(`/payouts/${p.id}`, { action: 'approve' })} then={all} />}
          {p.status === 'approved' && <Act label="Mark paid" run={ask('Bank or UPI transaction reference', (reference) => api(`/admin/payouts/${p.id}`, { action: 'paid', reference }))} then={all} />}
          {['prepared', 'approved'].includes(p.status) && <Act label="Failed" kind="danger" run={ask('What happened?', (note) => api(`/admin/payouts/${p.id}`, { action: 'fail', note }))} then={all} />}
        </>],
      ]} />
    </div>
  );
}

function Bills() {
  const settings = useData('/admin/settings');
  const bills = useData('/admin/list/invoices');
  return (
    <Card title="Tax invoices and credit notes">
      {settings.data && !settings.data.invoices && <p className="note warn">Invoices are not switched on. They need the company name, address, GSTIN and GST rate.</p>}
      <Load q={bills}>{(rows) => <Invoices rows={rows} />}</Load>
    </Card>
  );
}

function MoneyIn() {
  return (
    <List name="funding" file="payments" title="Money in and refunds" help="Record new money from the campaign’s own page." empty="No entries." columns={(reload) => [
      ['Date', (f) => day(f.created_at)], ['Campaign', (f) => f.campaign], ['Type', (f) => (f.kind === 'receipt' ? 'Received' : 'Refund')], ['Amount', (f) => <strong>{rupees(f.amount_paise)}</strong>], ['Reference', (f) => f.reference], ['Status', (f) => <Badge status={f.status} />],
      ['', (f) => f.kind === 'refund' && f.status === 'pending' && <>
        <Act label="Approve" kind="primary" run={post(`/refunds/${f.id}`, { decision: 'approve' })} then={reload} />
        <Act label="Reject" kind="danger" run={post(`/refunds/${f.id}`, { decision: 'reject' })} then={reload} />
      </>],
    ]} />
  );
}

const MONEY: [string, string, () => React.ReactNode][] = [['payouts', 'Creator payouts', Payouts], ['received', 'Money in and refunds', MoneyIn], ['invoices', 'Invoices', Bills]];

/* ---------- Affiliates ---------- */

function AffiliateApplications() {
  return (
    <List name="affiliates" title="Affiliates" help="Approve a person to give them a link. A link can be switched off at any time." empty="Nobody has applied yet." columns={(reload) => [
      ['Person', (a) => two(a.name, a.email)], ['How they will promote', (a) => <span className="sub">{a.channel}{a.website && <> · {link(a.website, 'Site')}</>}</span>],
      ['Status', (a) => <Badge status={a.status === 'suspended' ? 'rejected' : a.status} label={({ pending: 'To decide', approved: 'Active', rejected: 'Refused', suspended: 'Switched off' } as Record<string, string>)[a.status]} />],
      ['Visits / sign-ups / paid', (a) => a.code ? `${count(a.visits)} / ${count(a.signups)} / ${count(a.paying)}` : '—'],
      ['', (a) => (
        <>
          {a.status !== 'approved' && <Act label="Approve" kind="primary" run={post(`/affiliates/${a.id}`, { status: 'approved' })} then={reload} />}
          {a.status === 'pending' && <Act label="Refuse" kind="danger" run={ask('Reason shown to the person', (note) => api(`/admin/affiliates/${a.id}`, { status: 'rejected', note }))} then={reload} />}
          {a.status === 'approved' && <Act label="Switch off" kind="danger" run={ask('Reason shown to the person', (note) => api(`/admin/affiliates/${a.id}`, { status: 'suspended', note }))} then={reload} />}
        </>
      )],
    ]} />
  );
}

function AffiliatePayouts() {
  const [version, setVersion] = useState(0);
  const all = () => setVersion((v) => v + 1);
  return (
    <div key={version}>
      <List name="affiliate_balances" title="Waiting to be paid" help="Commissions past their hold. Prepare a payout; a second person approves it." empty="Nothing is ready to pay." columns={() => [
        ['Affiliate', (b) => two(b.name, b.payout_hint ?? 'No payout details yet')], ['Ready', (b) => <strong>{rupees(b.payable_paise)}</strong>],
        ['', (b) => <Act label="Prepare payout" kind="primary" run={post('/affiliate-payouts', { affiliate_id: b.id })} then={all} />],
      ]} />
      <List name="affiliate_payouts" title="Affiliate payouts" help="The person who prepares a payout cannot approve it. Send the money from the bank yourself, then record the reference." empty="No payouts." columns={() => [
        ['Affiliate', (p) => two(p.name, p.payout_hint)], ['Amount', (p) => <strong>{rupees(p.amount_paise)}</strong>], ['Status', (p) => <Badge status={p.status} />], ['Reference', (p) => p.reference ?? '—'],
        ['', (p) => (
          <>
            <Act label="View account" run={async () => { const d = await api(`/admin/affiliates/${p.affiliate_id}/payout-details`); window.alert(Object.entries(d).map(([k, v]) => `${k}: ${v}`).join('\n')); }} />
            {p.status === 'prepared' && <Act label="Approve" kind="primary" run={post(`/affiliate-payouts/${p.id}`, { action: 'approve' })} then={all} />}
            {p.status === 'approved' && <Act label="Mark paid" run={ask('Bank or UPI transaction reference', (reference) => api(`/admin/affiliate-payouts/${p.id}`, { action: 'paid', reference }))} then={all} />}
            {['prepared', 'approved'].includes(p.status) && <Act label="Failed" kind="danger" run={ask('What happened?', (note) => api(`/admin/affiliate-payouts/${p.id}`, { action: 'fail', note }))} then={all} />}
          </>
        )],
      ]} />
    </div>
  );
}

function AffiliateCommissions() {
  return (
    <List name="affiliate_commissions" title="Commissions" help="One per company, on its first monthly payment. Cancel one if the company is refunded or the sign-up is not genuine." empty="No commissions yet." columns={(reload) => [
      ['Affiliate', (c) => c.affiliate], ['Company', (c) => c.company], ['First payment', (c) => rupees(c.base_paise)], ['Commission', (c) => <strong>{rupees(c.amount_paise)}</strong>],
      ['Status', (c) => (c.status === 'void' ? <Badge status="rejected" label="Cancelled" /> : c.payout_id ? <Badge status="prepared" label="In a payout" /> : <Badge status={new Date(c.releases_at) > new Date() ? 'pending' : 'ready'} label={new Date(c.releases_at) > new Date() ? `Held until ${day(c.releases_at)}` : 'Ready'} />)],
      ['', (c) => c.status === 'held' && !c.payout_id && <Act label="Cancel" kind="danger" run={ask('Why is this cancelled?', (reason) => api(`/admin/affiliate-commissions/${c.id}/void`, { reason }))} then={reload} />],
    ]} />
  );
}

function CreatorReferrals() {
  return (
    <List name="creator_referrals" title="Creator referrals" help="A creator invited another creator. The inviter earns a share of the friend's paid rewards for a set time." empty="No creator has joined through an invite yet." columns={() => [
      ['Inviter', (c) => c.inviter], ['Friend', (c) => c.friend], ['Joined', (c) => day(c.joined_at)], ['Share', (c) => `${c.referral_bps / 100}%`], ['Earned so far', (c) => (c.earned_paise > 0 ? <strong>{rupees(c.earned_paise)}</strong> : '—')],
    ]} />
  );
}

function CreatorReferralShares() {
  return (
    <List name="creator_referral_bonuses" title="Referral shares" help="One per paid payout of an invited creator. Each is held, then paid with the inviter's other earnings. Cancel one if the sign-up is not genuine." empty="Nothing earned yet." columns={(reload) => [
      ['Inviter', (c) => c.inviter], ['Friend', (c) => c.friend], ['Friend was paid', (c) => rupees(c.base_paise)], ['Share', (c) => <strong>{rupees(c.amount_paise)}</strong>],
      ['Status', (c) => (c.status === 'void' ? <Badge status="rejected" label="Cancelled" /> : c.payout_id ? <Badge status="prepared" label="In a payout" /> : <Badge status={new Date(c.releases_at) > new Date() ? 'pending' : 'ready'} label={new Date(c.releases_at) > new Date() ? `Held until ${day(c.releases_at)}` : 'Ready'} />)],
      ['', (c) => c.status === 'held' && !c.payout_id && <Act label="Cancel" kind="danger" run={ask('Why is this cancelled?', (reason) => api(`/admin/creator-referrals/${c.id}/void`, { reason }))} then={reload} />],
    ]} />
  );
}

const AFFILIATES: [string, string, () => React.ReactNode, string?][] = [
  ['people', 'Affiliates', AffiliateApplications, 'affiliates_to_decide'], ['commissions', 'Commissions', AffiliateCommissions], ['payouts', 'Payouts', AffiliatePayouts, 'affiliates_to_pay'],
  ['creators', 'Creator referrals', CreatorReferrals], ['shares', 'Referral shares', CreatorReferralShares],
];

/* ---------- Plans, enquiries, team, security ---------- */

function Plans() {
  const q = useData('/admin/plans');
  const brands = useData('/admin/list/brands');
  return (
    <>
      <Card title="Credit plans" help="Plans appear on the public pricing page as soon as you save them.">
        <Load q={q}>{(rows) => <Table rows={rows} empty="No plans yet." columns={[
          ['Name', (p) => <strong>{p.name}</strong>], ['Type', (p) => (p.kind === 'pack' ? 'Credit pack' : 'Monthly plan')], ['Price', (p) => price(p.price_minor, p.currency)], ['Credits', (p) => `${count(p.credits)}${p.bonus_credits ? ` (${count(p.bonus_credits)} bonus)` : ''}`],
          ['On the site', (p) => <Badge status={p.active ? 'active' : 'hidden'} label={p.active ? 'Shown' : 'Hidden'} />],
          ['', (p) => <Act label={p.active ? 'Hide' : 'Show'} run={post(`/plans/${p.id}`, { active: !p.active })} then={q.reload} />],
        ]} />}</Load>
      </Card>
      <div className="two even">
        <Card title="Add a plan">
          <Form submit="Add plan" done="Plan added." onSubmit={async (v) => { await api('/admin/plans', v); q.reload(); }} fields={[
            { name: 'name', label: 'Plan name', required: true },
            { name: 'price_minor', label: 'Price', type: 'money', required: true },
            { name: 'currency', label: 'Currency', type: 'select', options: ['USD', 'INR'] },
            { name: 'credits', label: 'Credits (for a pack: the total the company receives)', type: 'number', required: true },
            { name: 'kind', label: 'Type', type: 'select', options: [['monthly', 'Monthly plan'], ['pack', 'Credit pack (top-up)']] },
            { name: 'bonus_credits', label: 'Bonus credits (monthly plan: added once in the first month; pack: the free part)', type: 'number' },
          ]} />
        </Card>
        <Card title="Add credits to a company" help="For money received by bank.">
          <Load q={brands}>{(rows) => rows.length === 0 ? <p className="quiet">No companies yet.</p> : (
            <Form submit="Add credits" done="Recorded." onSubmit={({ brand_id, ...v }) => api(`/admin/brands/${brand_id}/credits`, { ...v, credits: Number(v.credits) })} fields={[
              { name: 'brand_id', label: 'Company', type: 'select', options: rows.map((b: any) => [String(b.id), b.name] as [string, string]) },
              { name: 'credits', label: 'Credits (a minus number takes them back)', type: 'text', required: true },
              { name: 'reason', label: 'Reason', required: true },
              { name: 'reference', label: 'Payment reference', required: true },
            ]} />
          )}</Load>
        </Card>
      </div>
    </>
  );
}

function Team({ me }: { me?: string }) {
  return (
    <>
      <Staff me={me} />
      <List name="audit" title="Activity log" help="Every change made by staff. Entries cannot be edited or deleted." empty="Nothing recorded yet." columns={() => [
        ['When', (a) => new Date(a.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })], ['What happened', (a) => <strong>{words(a.action)}</strong>], ['On', (a) => words(a.subject)],
        ['Detail', (a) => <span className="sub">{details(a.detail)}</span>], ['Who', (a) => (a.actor_id === 'public' ? 'Visitor' : <code title={a.actor_id}>User {String(a.actor_id).slice(0, 8)}</code>)],
      ]} />
    </>
  );
}

function Security() {
  const [secret, setSecret] = useState<string>();
  const [error, setError] = useState<string>();
  return (
    <Card title="Two-factor sign-in" help="Staff need a code from an authenticator app to use these pages.">
      {!secret ? (
        <button className="btn primary" onClick={() => auth('mfa/enable', {}).then((d) => setSecret(d.secret)).catch((e) => setError(e.message))}>Set up two-factor sign-in</button>
      ) : (
        <>
          <p>In your authenticator app choose to add a key by hand, and enter: <code>{secret}</code></p>
          <Form submit="Confirm" done="Two-factor sign-in is on." onSubmit={(v) => auth('mfa/verify', v)} fields={[{ name: 'code', label: 'Six-digit code', required: true }]} />
        </>
      )}
      {error && <p className="note bad">{error}</p>}
    </Card>
  );
}

/* ---------- The panel ---------- */

export default function AdminPortal() {
  const [page, part] = useRoute();
  const overview = useLive('/admin/overview');
  const work = overview.data?.work;
  const who = useLive<{ role: string; user_id: string }>('/admin/me');
  const sum = (...keys: string[]) => keys.reduce((n, key) => n + (work?.[key] ?? 0), 0);
  const groups: [string, NavItem[]][] = [
    ['', [{ id: 'home', label: 'Home', icon: 'home' }]],
    ['Work', [
      { id: 'campaigns', label: 'Campaigns', icon: 'campaigns', waiting: sum('campaigns_to_price') },
      { id: 'review', label: 'Review queue', icon: 'review', waiting: sum('posts_to_review', 'views_to_verify', 'unusual_views', 'applications', 'open_disputes') },
      { id: 'people', label: 'People', icon: 'people', waiting: sum('kyc_to_check', 'accounts_to_check', 'brands_to_check') },
      { id: 'offers', label: 'Direct offers', icon: 'posts', waiting: sum('offers_to_pay', 'offers_to_payout') },
      { id: 'enquiries', label: 'Enquiries', icon: 'enquiries', waiting: sum('new_enquiries') },
    ]],
    ['Money', [{ id: 'money', label: 'Payments', icon: 'money' }, { id: 'plans', label: 'Plans and credits', icon: 'plans' }, { id: 'affiliates', label: 'Affiliates', icon: 'link', waiting: sum('affiliates_to_decide', 'affiliates_to_pay') }]],
    ['Settings', [{ id: 'team', label: 'Staff and activity', icon: 'team' }, { id: 'security', label: 'Security', icon: 'security' }]],
  ];
  const screens: Record<string, [string, string, React.ReactNode]> = {
    home: ['Home', 'What needs you, and how the business is doing.', <Home key="home" overview={overview} />],
    campaigns: part ? ['Campaign', 'One campaign, step by step.', <Campaign key={part} id={Number(part)} />] : ['Campaigns', 'Every video and campaign sent to you.', <Campaigns key="all" />],
    review: ['Review queue', 'Everything waiting for a yes or no.', <Sections key="review" page="review" part={part} sections={REVIEW} work={work} />],
    people: ['People', 'Creators, their accounts, and companies.', <Sections key="people" page="people" part={part} sections={PEOPLE} work={work} />],
    offers: part ? ['Direct offer', 'One offer between a brand and a creator.', <OffersScreen key={part} role="admin" part={part} />] : ['Direct offers', 'Brand to creator offers: record payments, then pay the creator.', <OffersScreen key="offers" role="admin" part="" />],
    enquiries: ['Enquiries', 'Messages from the contact form.', <Enquiries key="enquiries" role={who.data?.role} />],
    creator: ['Creator', 'Everything about one creator.', <CreatorPage key={part} userId={part} role={who.data?.role} />],
    company: ['Company', 'Everything about one company.', <CompanyPage key={part} id={Number(part)} />],
    money: ['Payments', 'What you pay out and what you received.', <Sections key="money" page="money" part={part} sections={MONEY} />],
    plans: ['Plans and credits', 'What brands can buy.', <Plans key="plans" />],
    affiliates: ['Affiliates', 'People who refer companies, and what they earn.', <Sections key="affiliates" page="affiliates" part={part} sections={AFFILIATES} work={work} />],
    team: ['Staff and activity', 'Who can use this panel, and what they did.', <Team key="team" me={who.data?.user_id} />],
    security: ['Security', 'Protect your sign-in.', <Security key="security" />],
  };
  const [title, help, screen] = screens[page] ?? screens.home;
  return <Shell tag="Admin" path="/admin" groups={groups} page={page === 'creator' || page === 'company' ? 'people' : screens[page] ? page : 'home'} title={title} help={help}>{screen}</Shell>;
}
