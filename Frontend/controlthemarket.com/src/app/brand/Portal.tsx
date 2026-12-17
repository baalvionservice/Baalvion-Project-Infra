'use client';
import { useEffect, useState } from 'react';
import { api, referral, upload, useData } from '@/lib/client';
import { count, day, PLATFORM_NAMES, price as money, rupees, SITE } from '@/lib/site';
import { Act, Form, Invoices, Load, Notifications, Table, VersionMaker, versionLook, VideoFile, type Field } from '@/components/ui';
import { Badge, Card, go, many, NavItem, PlatformBars, Segments, Shell, Stats, Step, Todo, Todos, two, useLive, useRoute } from '@/components/kit';
import { FindCreators, OffersScreen } from '@/components/offers';

const INVITE = 'ctm_invite';
const changed = () => window.dispatchEvent(new Event('ctm:changed'));

const priceOf = (c: any) => c.creator_pool_paise + c.service_fee_paise + c.operations_paise;
const owes = (c: any) => Boolean(c.brand_approved_at) && c.funded_paise < priceOf(c) && ['priced', 'funded', 'active', 'paused'].includes(c.status);
const STAGE: Record<string, string> = {
  draft: 'Draft, not sent', review: 'We are checking it', priced: 'Price ready', funded: 'Paid, starting soon', active: 'Running', paused: 'Paused',
  capped: 'Reward pool used up', completed: 'Completed', reconciled: 'Completed', settled: 'Finished', rejected: 'Not accepted', cancelled: 'Cancelled',
};
const Stage = ({ c }: { c: any }) => <Badge status={c.status} label={c.status === 'priced' && c.brand_approved_at ? 'Waiting for payment' : STAGE[c.status]} />;
const nextStep = (c: any, owner: boolean) => {
  if (c.status === 'draft') return 'Upload your video, then send the campaign to us.';
  if (c.status === 'review') return 'We are watching your video and working out a price. Nothing for you to do.';
  if (c.status === 'priced' && !c.brand_approved_at) return owner ? 'Read the price below and approve it.' : 'The account owner needs to approve the price.';
  if (owes(c)) return owner ? `Pay ${rupees(priceOf(c) - c.funded_paise)}. See how under Price below.` : 'The account owner needs to pay.';
  if (c.status === 'funded') return 'Payment received. We will start the campaign.';
  if (c.status === 'active') return 'Running. Approve new versions and watch the results.';
  return ({ paused: 'Paused by our team.', capped: 'The reward pool is used up.', completed: 'Finished. Views are being confirmed.', reconciled: 'Finished.', settled: 'Finished.', rejected: c.status_note || 'We could not accept this one.', cancelled: 'Cancelled.' } as Record<string, string>)[c.status];
};

/** Shown to someone who opened an invitation link; the link is kept while they sign up. */
function JoinTeam() {
  const [token, setToken] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean }>();
  useEffect(() => setToken(window.localStorage.getItem(INVITE)), []);
  if (message && !message.bad) return <p className="note" role="status">{message.text}</p>;
  if (!token) return null;
  const forget = () => { window.localStorage.removeItem(INVITE); setToken(null); };
  return (
    <Card title="You have an invitation" help="Someone asked you to join their company’s team.">
      <button className="btn small primary" onClick={async () => {
        try {
          const { joined } = await api('/brand/join', { token });
          window.localStorage.removeItem(INVITE);
          setMessage({ text: `You joined ${joined}. Open Campaigns to see its work.` });
          changed();
        } catch (e) { setMessage({ text: (e as Error).message, bad: true }); }
      }}>Join the team</button>{' '}
      <button className="btn small" onClick={forget}>Not now</button>
      {message && <p className="note bad" role="status">{message.text}</p>}
    </Card>
  );
}

/* ---------- Developers ---------- */

function Developers() {
  const q = useData('/brand/api-keys');
  const [fresh, setFresh] = useState<{ name: string; key: string }>();
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Card title="API keys" help="A key lets your own program upload videos, make versions and read results. Keep it secret: anyone with it can spend your credits. It cannot change your company, team or payments.">
        {fresh && (
          <div className="note warn" role="status">
            <p><strong>Copy your key now.</strong> It is shown only this once. If you lose it, revoke it and make a new one.</p>
            <div className="link-box">
              <input readOnly value={fresh.key} aria-label="New API key" onFocus={(e) => e.currentTarget.select()} />
              <button className="btn primary" onClick={() => navigator.clipboard.writeText(fresh.key).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}>{copied ? 'Copied' : 'Copy key'}</button>
            </div>
          </div>
        )}
        <Load q={q}>{(rows: any[]) => <Table rows={rows} empty="No keys yet." columns={[
          ['Name', (k) => <strong>{k.name}</strong>], ['Starts with', (k) => <code>{k.prefix}…</code>], ['Made', (k) => day(k.created_at)],
          ['Last used', (k) => (k.last_used_at ? day(k.last_used_at) : 'Never')],
          ['', (k) => (k.revoked_at ? <Badge status="rejected" label="Revoked" /> : <Act label="Revoke" kind="danger" confirm={`Revoke "${k.name}"? Programs using it stop working at once.`} run={() => api(`/brand/api-keys/${k.id}`, undefined, 'DELETE')} then={q.reload} />)],
        ]} />}</Load>
      </Card>
      <Card title="Make a key" help="Up to five at a time. Give each program its own key, so you can revoke one without stopping the others.">
        <Form submit="Make key" onSubmit={async (v) => { setFresh(await api('/brand/api-keys', v)); setCopied(false); q.reload(); }} fields={[{ name: 'name', label: 'Name (for example "Production server")', required: true }]} />
        <p className="quiet"><a href="/developers" target="_blank" rel="noreferrer">Read the API guide</a></p>
      </Card>
    </>
  );
}

/* ---------- Sending a video ---------- */

/** The two things a person must tell us about a video they send. */
function Consent({ rights, setRights, ai, setAi }: { rights: boolean; setRights: (v: boolean) => void; ai: boolean; setAi: (v: boolean) => void }) {
  return (
    <>
      <label className="check"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
        <span>I own this video or have permission to use it, everyone in it has agreed, and I allow it to be edited into versions and posted as paid promotion.</span></label>
      <label className="check"><input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} />
        <span>It shows AI-generated people or scenes. We will switch on each platform’s AI label; nothing is written on the video.</span></label>
    </>
  );
}
const sendVideo = (campaign: number, file: File, ai: boolean) =>
  upload(`/brand/campaigns/${campaign}/videos?rights=1&ai=${ai ? 1 : 0}&name=${encodeURIComponent(file.name)}`, file);

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

/** One form for anyone: who you are, your video, where it should go and your budget. */
function Promote() {
  const me = useData('/brand/me');
  const [file, setFile] = useState<File>();
  const [rights, setRights] = useState(false);
  const [ai, setAi] = useState(false);
  const [sent, setSent] = useState(false);
  // If the upload fails after the request is saved, trying again reuses it.
  const [draft, setDraft] = useState<number>();
  if (sent) {
    return (
      <Card title="Your video is with us">
        <p className="note">Sent. Our team will watch your video and send you a price. You will see it under Campaigns, and nothing is charged before you approve.</p>
        <button className="btn small primary" onClick={() => go('campaigns')}>See my campaigns</button>
      </Card>
    );
  }
  return (
    <Load q={me}>{({ brand }) => (
      <>
        <ul className="how">
          <li><strong>1. Send your video</strong><span>Tell us who should see it.</span></li>
          <li><strong>2. Get a price</strong><span>Nothing is charged before you approve.</span></li>
          <li><strong>3. Creators post it</strong><span>From their own accounts. We do not promise a number of views.</span></li>
        </ul>
        <Card title="Your video" help="MP4 or MOV, up to 3 minutes.">
          <label>Your video (MP4 or MOV, up to 3 minutes)
            <input type="file" accept="video/mp4,video/quicktime" onChange={(e) => setFile(e.target.files?.[0])} />
          </label>
          <p />
          <Consent rights={rights} setRights={setRights} ai={ai} setAi={setAi} />
        </Card>
        <Card title="About it">
          <Form submit="Send my video" onSubmit={async (v) => {
            if (!file) throw new Error('Choose your video first');
            if (!rights) throw new Error('Confirm that the video is yours to use');
            if (!brand) await api('/brand/me', { name: v.name, legal_name: v.name, contact_email: v.contact_email, ref: referral() }, 'PUT');
            let id = draft;
            if (!id) {
              id = (await api('/brand/campaigns', {
                title: v.title, objective: 'More views for my video', brief: v.brief, platforms: v.platforms,
                starts_at: inDays(0), ends_at: inDays(v.days), requested_budget_paise: v.budget,
              })).id as number;
              setDraft(id);
            }
            await sendVideo(id, file, ai);
            await api(`/brand/campaigns/${id}/submit`, {});
            setSent(true);
          }} fields={[
            ...(brand ? [] : [
              { name: 'name', label: 'Your name or brand name', required: true },
              { name: 'contact_email', label: 'Email', type: 'email' as const, required: true },
            ]),
            { name: 'title', label: 'Name of your video', required: true, hint: 'At least 5 letters.' },
            { name: 'brief', label: 'What is it about, and who should see it?', type: 'textarea', required: true, hint: 'At least 20 letters.' },
            { name: 'platforms', label: 'Where should it be posted?', type: 'multi', options: Object.entries(PLATFORM_NAMES), value: ['youtube', 'instagram'] },
            { name: 'days', label: 'For how many days?', type: 'number', required: true, value: 30 },
            { name: 'budget', label: 'Your budget (₹)', type: 'money', required: true, hint: 'At least ₹1,000.' },
          ]} />
        </Card>
      </>
    )}</Load>
  );
}

const dateOnly = (value?: string) => value?.slice(0, 10);
const briefFields = (c?: any): Field[] => [
  { name: 'title', label: 'Campaign title', required: true, value: c?.title },
  { name: 'objective', label: 'Goal', required: true, hint: 'For example: launch awareness for a new shoe among runners.', value: c?.objective },
  { name: 'brief', label: 'Brief', type: 'textarea', required: true, hint: 'Product, audience, what creators should show and say.', value: c?.brief },
  { name: 'asset_url', label: 'Link to the campaign video and assets', type: 'url', value: c?.asset_url },
  { name: 'landing_url', label: 'Landing page', type: 'url', value: c?.landing_url },
  { name: 'allowed_edits', label: 'Allowed edits', type: 'textarea', value: c?.allowed_edits },
  { name: 'prohibited_claims', label: 'Claims creators must not make', type: 'textarea', value: c?.prohibited_claims },
  { name: 'disclosure_tag', label: 'Advertising label', type: 'select', options: ['#Ad', '#Sponsored', 'Paid partnership'], value: c?.disclosure_tag },
  { name: 'platforms', label: 'Platforms', type: 'multi', options: Object.entries(PLATFORM_NAMES), value: c?.platforms },
  { name: 'country', label: 'Target country (two letters)', value: c?.country ?? 'IN', required: true },
  { name: 'language', label: 'Language', value: c?.language },
  { name: 'starts_at', label: 'Start date', type: 'date', required: true, value: dateOnly(c?.starts_at) },
  { name: 'ends_at', label: 'End date', type: 'date', required: true, value: dateOnly(c?.ends_at) },
  { name: 'requested_budget_paise', label: 'Budget you have in mind (₹)', type: 'money', required: true, value: c ? c.requested_budget_paise / 100 : undefined },
];
// The end date is a whole day.
const briefBody = (v: any) => ({ ...v, ends_at: v.ends_at && `${v.ends_at}T23:59:59Z` });

function NewCampaign() {
  return (
    <Card title="Campaign brief" help="We review it and reply with a price for you to approve. Nothing is charged at this step.">
      <Form submit="Save draft" done="Saved as a draft. Open Campaigns and send it for review." onSubmit={async (v) => { await api('/brand/campaigns', briefBody(v)); changed(); }} fields={briefFields()} />
    </Card>
  );
}

/* ---------- Campaigns ---------- */

const FILTERS: [string, string, (c: any) => boolean][] = [
  ['all', 'All', () => true],
  ['you', 'Waiting for you', (c) => c.status === 'draft' || (c.status === 'priced' && !c.brand_approved_at) || owes(c)],
  ['us', 'With us', (c) => c.status === 'review' || c.status === 'funded'],
  ['running', 'Running', (c) => ['active', 'paused', 'capped'].includes(c.status)],
  ['done', 'Finished', (c) => ['completed', 'reconciled', 'settled', 'rejected', 'cancelled'].includes(c.status)],
];

function Campaigns() {
  const q = useData('/brand/campaigns');
  const [filter, setFilter] = useState('all');
  return (
    <Load q={q}>{(all: any[]) => (
      <>
        <Segments value={filter} onChange={setFilter} options={FILTERS.map(([id, label, match]) => ({ id, label, waiting: all.filter(match).length }))} />
        <Card title="Campaigns" action={<button className="btn small primary" onClick={() => go('new')}>New campaign</button>}>
          <Table rows={all.filter(FILTERS.find(([id]) => id === filter)![2])} empty="No campaigns here." columns={[
            ['Campaign', (c) => two(c.title, `${day(c.starts_at)} to ${day(c.ends_at)}`)],
            ['Stage', (c) => <Stage c={c} />],
            ['Verified views', (c) => <strong>{count(c.views)}</strong>],
            ['Budget', (c) => rupees(priceOf(c) || c.requested_budget_paise)],
            ['', (c) => <button className="btn small primary" onClick={() => go(`campaigns/${c.id}`)}>Open</button>],
          ]} />
        </Card>
      </>
    )}</Load>
  );
}

function Versions({ id }: { id: number }) {
  const q = useData(`/brand/campaigns/${id}/videos`);
  const [file, setFile] = useState<File>();
  const [state, setState] = useState<string>();
  const [rights, setRights] = useState(false);
  const [ai, setAi] = useState(false);
  const working = q.data?.versions.some((v: any) => v.status === 'queued' || v.status === 'rendering');
  const { reload } = q;
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(reload, 4000);
    return () => clearInterval(timer);
  }, [working, reload]);
  const review = (ids: number[], decision: string) => () => api(`/brand/campaigns/${id}/versions/review`, { ids, decision });
  return (
    <Load q={q}>{(d) => {
      const waiting = d.versions.filter((v: any) => v.status === 'ready' && v.review === 'pending').map((v: any) => v.id);
      return (
        <>
          <Step n={1} title="Upload your video" help="MP4 or MOV, up to 3 minutes.">
            <label>Upload your video (MP4 or MOV, up to 3 minutes)
              <input type="file" accept="video/mp4,video/quicktime" onChange={(e) => setFile(e.target.files?.[0])} />
            </label>
            <p />
            <Consent rights={rights} setRights={setRights} ai={ai} setAi={setAi} />
            <p><button className="btn small primary" disabled={!file || !rights} onClick={async () => {
              setState('Uploading…');
              try { await sendVideo(id, file!, ai); setState('Uploaded.'); q.reload(); }
              catch (e) { setState((e as Error).message); }
            }}>Upload</button> <span role="status" className="muted">{state}</span></p>
            <div className="videos">{d.videos.map((x: any) => <div key={x.id}><div style={{ marginBottom: 8 }}>{two(x.original_name, `Sent ${day(x.created_at)}`)}</div><VideoFile id={x.id} source />{' '}<Act label="Remove" kind="danger" confirm={`Remove ${x.original_name} and the versions made from it? This cannot be undone.`} run={() => api(`/brand/campaigns/${id}/videos/${x.id}`, undefined, 'DELETE')} then={q.reload} /></div>)}</div>
          </Step>
          {d.videos.length > 0 && (
            <Step n={2} title="Make versions" help={`One video becomes many versions. Credits: ${count(d.credits)} (${d.credits_per_version} per version).`}>
              <VersionMaker videos={d.videos} styles={d.styles} max={d.max_versions} credits={d.credits_per_version} done={q.reload} send={(video, input) => api(`/brand/campaigns/${id}/videos/${video}/versions`, input)}
                suggest={d.suggestions ? () => api(`/brand/campaigns/${id}/suggest`, {}) : undefined} />
            </Step>
          )}
          <Step n={3} title="Check and approve" help="Only approved versions can be posted.">
            {waiting.length > 0 && <p><Act label={`Approve all ${waiting.length} ready versions`} kind="primary" run={review(waiting.slice(0, 1000), 'approved')} then={q.reload} /></p>}
            <Table rows={d.versions} empty="No versions yet." columns={[
              ['Version', (v) => two(v.hook, `${versionLook(d.styles, v)}${v.caption ? ` · ${v.caption}` : ''}`)],
              ['Video', (v) => (v.removed ? <span className="quiet">Removed</span> : v.status === 'ready' ? <VideoFile id={v.id} /> : v.status === 'failed' ? <span className="quiet">Failed, credit returned</span> : 'Being made…')],
              ['Your review', (v) => (v.status !== 'ready' ? '' : <><Badge status={v.review} />{!v.held_by && <div>
                {v.review !== 'approved' && <Act label="Approve" kind="primary" run={review([v.id], 'approved')} then={q.reload} />}
                {v.review !== 'rejected' && <Act label="Reject" kind="danger" run={review([v.id], 'rejected')} then={q.reload} />}
              </div>}</>)],
              ['Creator', (v) => (v.post_url ? <a href={v.post_url} target="_blank" rel="noreferrer">{v.held_by}: posted</a> : v.held_by ?? '')],
            ]} />
          </Step>
        </>
      );
    }}</Load>
  );
}

function Campaign({ id, owner }: { id: number; owner: boolean }) {
  const q = useData(`/brand/campaigns/${id}`);
  const plans = useData('/public/plans').data;
  const cards = plans?.card_payments;
  const tax = plans?.tax_included;
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState('videos');
  const reload = () => { q.reload(); changed(); };
  return (
    <Load q={q}>{(c) => {
      const price = priceOf(c);
      return (
        <>
          <p><button className="back" onClick={() => go('campaigns')}>← All campaigns</button></p>
          <section className="panel">
            <div className="head">
              <div><h2 className="big-title">{c.title}</h2><p>{c.platforms.map((p: string) => PLATFORM_NAMES[p]).join(', ')} · {day(c.starts_at)} to {day(c.ends_at)}</p></div>
              <Stage c={c} />
            </div>
            <p className="next"><strong>Next step:</strong> {nextStep(c, owner)}</p>
            <dl className="facts-row">
              <div><dt>Verified views</dt><dd>{count(c.views)}</dd></div>
              <div><dt>Videos with checked views</dt><dd>{count(c.videos)} <span className="sub">from {many(c.creators, 'creator')}</span></dd></div>
              <div><dt>Reward pool used</dt><dd>{c.creator_pool_paise ? <>{rupees(c.accrued_paise)} <span className="sub">of {rupees(c.creator_pool_paise)}</span></> : 'No price yet'}</dd></div>
              <div><dt>Cost per 1,000 views</dt><dd>{c.views ? rupees(Math.round((c.funded_paise * 1000) / c.views)) : 'No views yet'}</dd></div>
            </dl>
            <p className="buttons">
              {c.status === 'draft' && <Act label="Send for review" kind="primary" run={() => api(`/brand/campaigns/${id}/submit`, {})} then={reload} />}
              {c.status === 'draft' && <button className="btn small" onClick={() => setEditing(!editing)}>{editing ? 'Close' : 'Edit draft'}</button>}
              {c.status === 'draft' && <Act label="Delete draft" kind="danger" confirm="Delete this draft and its videos? This cannot be undone." run={() => api(`/brand/campaigns/${id}`, undefined, 'DELETE')} then={() => go('campaigns')} />}
              <button className="btn small" onClick={() => window.print()}>Print report</button>
            </p>
          </section>
          {editing && c.status === 'draft' && (
            <Card title="Edit draft">
              <Form submit="Save changes" onSubmit={async (v) => { await api(`/brand/campaigns/${id}`, briefBody(v), 'PUT'); setEditing(false); reload(); }} fields={briefFields(c)} />
            </Card>
          )}
          {price > 0 && (
            <Card title="Price" help={owner ? (tax ? 'Prices include tax.' : undefined) : 'Only the account owner can approve the price and pay.'}>
              <dl className="lines">
                <div><dt>Creator reward pool</dt><dd>{rupees(c.creator_pool_paise)}</dd></div>
                <div><dt>Service fee</dt><dd>{rupees(c.service_fee_paise)}</dd></div>
                <div><dt>Operations, production and payment costs</dt><dd>{rupees(c.operations_paise)}</dd></div>
                <div><dt>Payment needed to start</dt><dd>{rupees(c.activation_minimum_paise)}</dd></div>
                <div><dt>Creator rate per 10,00,000 views</dt><dd>{rupees(c.rate_paise_per_million)}</dd></div>
                <div><dt>Received from you</dt><dd>{rupees(c.funded_paise)}</dd></div>
                <div><dt>{tax ? 'Total, tax included' : 'Total'}</dt><dd>{rupees(price)}</dd></div>
              </dl>
              {owner && c.status === 'priced' && !c.brand_approved_at && (
                <Form submit="Approve price" onSubmit={async (v) => { await api(`/brand/campaigns/${id}/approve-price`, v); reload(); }} fields={[
                  { name: 'accept_terms', label: 'I approve this price and accept the brand terms.', type: 'check' },
                  { name: 'allow_public_case_study', label: 'You may publish this campaign’s results (brand name, views, videos, creators) on the public site.', type: 'check' },
                ]} />
              )}
              {owner && owes(c) && (
                <>
                  <p className="note">Approved. {rupees(price - c.funded_paise)} is still to be paid. {cards ? 'Pay by card here, or by bank transfer.' : 'Pay by bank transfer.'} Write to <a href={`mailto:${SITE.email}`}>{SITE.email}</a> for the bank details. The campaign starts after the money is received.</p>
                  {cards && <p><Act label="Pay by card" kind="primary" run={async () => { window.location.href = (await api(`/brand/campaigns/${id}/pay`, {})).url; }} /></p>}
                </>
              )}
            </Card>
          )}
          <Segments value={tab} onChange={setTab} options={[{ id: 'videos', label: 'Videos and versions' }, { id: 'posts', label: 'Creator posts' }]} />
          {tab === 'videos' ? <Versions id={id} /> : (
            <Card title="Creator posts" help="What creators have published for this campaign.">
              <Table rows={c.content} empty="No videos yet." columns={[
                ['Creator', (p) => p.handle],
                ['Video', (p) => <a href={p.url} target="_blank" rel="noreferrer">{PLATFORM_NAMES[p.platform]}</a>],
                ['Review', (p) => <Badge status={p.status} />],
                ['Verified views', (p) => (p.views == null ? 'Not yet' : <strong>{count(p.views)}</strong>)],
              ]} />
            </Card>
          )}
        </>
      );
    }}</Load>
  );
}

/* ---------- Home ---------- */

const BRAND_STEPS: [string, string][] = [
  ['Send your video', 'Say where it should go and your budget.'],
  ['Get a price', 'We reply before anything is charged.'],
  ['Approve and pay', 'The campaign starts after your approval.'],
  ['Creators post it', 'Each post is reviewed and labelled as advertising.'],
  ['See checked views', 'Our team confirms the views. Views are not guaranteed.'],
];

/** What happens after a video is sent, and where to ask. */
function BrandGuide() {
  return (
    <>
      <Card title="How a campaign runs">
        <ol className="steps">
          {BRAND_STEPS.map(([title, help], i) => <li key={title}><b aria-hidden="true">{i + 1}</b><div><strong>{title}</strong><small>{help}</small></div></li>)}
        </ol>
        <p className="links"><a href="/policies/brand-terms">Brand terms</a><a href="/policies/disputes-and-refunds">Disputes and refunds</a></p>
      </Card>
      <Card title="Need help?">
        <p className="quiet">Write to <a href={`mailto:${SITE.email}`}>{SITE.email}</a> from the email of your account.</p>
        <p className="links"><a href="/contact">Contact us</a></p>
      </Card>
    </>
  );
}

function Home({ campaigns, brand, owner }: { campaigns: any[]; brand: any; owner: boolean }) {
  const reach = useData('/brand/reach');
  const credits = useData('/brand/credits');
  const tax = useData('/public/plans').data?.tax_included;
  const offerList = useData<any[]>('/brand/offers');
  const running = campaigns.filter((c) => ['active', 'paused', 'capped'].includes(c.status)).length;
  const todo: Todo[] = [];
  for (const c of campaigns) {
    if (c.status === 'draft') todo.push({ key: `d${c.id}`, to: `campaigns/${c.id}`, label: `Send “${c.title}” to us`, help: 'It is still a draft.' });
    if (owner && c.status === 'priced' && !c.brand_approved_at) todo.push({ key: `p${c.id}`, to: `campaigns/${c.id}`, label: `Approve the price for “${c.title}”`, help: `${rupees(priceOf(c))}${tax ? ', tax included' : ''}.` });
    if (owner && owes(c)) todo.push({ key: `m${c.id}`, to: `campaigns/${c.id}`, label: `Pay for “${c.title}”`, help: `${rupees(priceOf(c) - c.funded_paise)} still to be paid.` });
  }
  for (const o of offerList.data ?? []) {
    if (owner && o.status === 'countered' && !o.expired) todo.push({ key: `oc${o.id}`, to: `offers/${o.id}`, label: `@${o.handle} asked for a new fee`, help: o.title });
    if (owner && o.status === 'accepted') todo.push({ key: `op${o.id}`, to: `offers/${o.id}`, label: `Pay for the offer “${o.title}”`, help: `${rupees(o.total_paise)} to Control The Market.` });
    if (o.status === 'delivered') todo.push({ key: `od${o.id}`, to: `offers/${o.id}`, label: `Check the post for “${o.title}”`, help: 'Approve it or ask for a change.' });
  }
  return (
    <>
      <div className="welcome hello">
        <div><h2>{brand.name}</h2><p>{running ? `${many(running, 'campaign')} running now.` : 'No campaign is running right now.'}</p></div>
        <p className="buttons">
          <button type="button" className="btn small" onClick={() => go('promote')}>Promote a video</button>
          <button type="button" className="btn small" onClick={() => go('new')}>New campaign</button>
        </p>
      </div>
      <Notifications />
      <Stats items={[
        ['Verified views', reach.data ? count(reach.data.verified) : '…', reach.data ? `${count(reach.data.reported)} reported by platforms` : ''],
        ['Creator posts', reach.data ? count(reach.data.posts) : '…', 'across your campaigns'],
        ['Running campaigns', count(running), many(campaigns.length, 'campaign') + ' in total'],
        ['Credits', credits.data ? count(credits.data.balance) : '…', 'for making versions'],
      ]} />
      <div className="two">
      <div>
      <Todos items={todo} />
      <Card title="Latest campaigns">
        <Table rows={campaigns.slice(0, 5)} empty="No campaigns yet. Send your first video." columns={[
          ['Campaign', (c) => <button className="name" onClick={() => go(`campaigns/${c.id}`)}>{two(c.title, `${day(c.starts_at)} to ${day(c.ends_at)}`)}</button>],
          ['Stage', (c) => <Stage c={c} />],
          ['Verified views', (c) => <strong>{count(c.views)}</strong>],
        ]} />
      </Card>
      <Card title="Views by platform" help="Reported is what the platform says. Checked is what our team confirmed.">
        <Load q={reach}>{(r) => <PlatformBars reach={r} />}</Load>
      </Card>
      </div>
      <div><BrandGuide /></div>
      </div>
    </>
  );
}

/* ---------- Account ---------- */

function Credits({ owner }: { owner: boolean }) {
  const q = useData('/brand/credits');
  const plans = useData('/public/plans');
  const open = (path: string, planId: number, interval?: string) => async () => { window.location.href = (await api(path, { plan_id: planId, ...(interval ? { interval } : {}) })).url; };
  return (
    <Load q={q}>{(c) => (
      <>
        <Stats items={[['Credit balance', count(c.balance), 'for making versions']]} />
        {c.subscription && (
          <Card title={`${c.subscription.billing_interval === 'year' ? 'Yearly' : 'Monthly'} plan: ${c.subscription.name}`} help={`${money(c.subscription.amount_minor, c.subscription.currency)} ${c.subscription.billing_interval === 'year' ? 'a year' : 'a month'} for ${count(c.subscription.credits_per_payment)} credits.`}>
            <p>
              {c.subscription.status === 'created' ? 'The payment was not finished.'
                : c.subscription.status === 'halted' ? 'Stopped: the last payment did not go through.'
                  : c.subscription.cancel_at_end ? `Ends ${c.subscription.current_end ? day(c.subscription.current_end) : (c.subscription.billing_interval === 'year' ? 'after this year' : 'after this month')}.`
                    : `Renews ${c.subscription.current_end ? day(c.subscription.current_end) : (c.subscription.billing_interval === 'year' ? 'every year' : 'every month')}.`}
            </p>
            {owner && !c.subscription.cancel_at_end && <Act label="Cancel plan" kind="danger" confirm="Stop this plan from renewing?" run={() => api('/brand/subscription', undefined, 'DELETE')} then={q.reload} />}
          </Card>
        )}
        <Card title="Buy credits" help={owner ? undefined : 'Only the account owner can buy credits.'}>
          <Load q={plans}>{(p) => (
            <>
              {p.plans.length === 0 && <p className="note">No plans are published yet. Contact us for credits.</p>}
              {p.plans.length > 0 && !p.card_payments && <p className="note warn">Card payments are not open yet. Pay by bank transfer and we add the credits.</p>}
              <div className="cards">{p.plans.map((plan: any) => (
                <div className="panel" key={plan.id}>
                  <h3>{plan.name}</h3><div className="rate">{money(plan.price_minor, plan.currency)}</div><p className="quiet">{count(plan.credits)} credits{plan.yearly_price_minor ? ` a month, or ${money(plan.yearly_price_minor, plan.currency)} a year for ${count(plan.yearly_credits)} credits (save ${p.yearly_discount_percent}%)` : ''}</p>
                  {p.card_payments && owner && <p className="buttons">
                    <Act label="Pay once" kind="primary" run={open('/brand/orders', plan.id)} />
                    {(!c.subscription || c.subscription.status === 'created') && plan.kind === 'monthly' && <Act label="Renew monthly" confirm={`Pay ${money(plan.price_minor, plan.currency)} every month until you cancel?`} run={open('/brand/subscription', plan.id)} />}
                    {(!c.subscription || c.subscription.status === 'created') && plan.yearly_price_minor > 0 && <Act label={`Pay yearly (save ${p.yearly_discount_percent}%)`} confirm={`Pay ${money(plan.yearly_price_minor, plan.currency)} now for twelve months, with all ${count(plan.yearly_credits)} credits added at once, and every year until you cancel?`} run={open('/brand/subscription', plan.id, 'year')} />}
                  </p>}
                </div>
              ))}</div>
            </>
          )}</Load>
        </Card>
        <Card title="History">
          <Table rows={c.history} empty="Nothing yet." columns={[['Date', (h) => day(h.created_at)], ['What', (h) => h.reason], ['Credits', (h) => <strong>{count(h.credits)}</strong>]]} />
        </Card>
      </>
    )}</Load>
  );
}

function Company() {
  const q = useData('/brand/me');
  return (
    <Load q={q}>{({ brand: b }) => (b?.my_role === 'member' ? (
      <Card title="Company details" help="Only the account owner can change these.">
        <dl className="lines about">
          <div><dt>Brand name</dt><dd>{b.name}</dd></div>
          <div><dt>Legal company name</dt><dd>{b.legal_name}</dd></div>
          <div><dt>Billing email</dt><dd>{b.contact_email}</dd></div>
        </dl>
      </Card>
    ) : (
      <Card title="Company details" help={b ? undefined : 'Add your company to create a campaign.'} action={b && <Badge status={b.status} label={({ pending: 'Being checked', verified: 'Verified', rejected: 'Not verified' } as Record<string, string>)[b.status]} />}>
        {b?.status === 'rejected' && <p className="note warn">We could not verify your company. Correct the details, or keep them as they are, and send them again.</p>}
        <Form submit={b?.status === 'rejected' ? 'Send again' : 'Save company'} done="Saved." onSubmit={async (v) => { await api('/brand/me', { ...v, ref: referral() }, 'PUT'); q.reload(); changed(); }} fields={[
          { name: 'name', label: 'Brand name', required: true, value: b?.name },
          { name: 'legal_name', label: 'Legal company name', required: true, value: b?.legal_name },
          { name: 'website', label: 'Website', type: 'url', value: b?.website },
          { name: 'gstin', label: 'GSTIN (India, optional)', value: b?.gstin },
          { name: 'contact_email', label: 'Billing email', type: 'email', required: true, value: b?.contact_email },
          { name: 'contact_phone', label: 'Phone', type: 'tel', value: b?.contact_phone },
        ]} />
      </Card>
    ))}</Load>
  );
}

function Members({ owner }: { owner: boolean }) {
  const q = useData('/brand/team');
  const [link, setLink] = useState<{ link: string; emailed: boolean }>();
  return (
    <>
      {owner && (
        <Card title="Invite someone" help="They work on campaigns and videos. Only you handle prices, payments, invoices and the team.">
          <Form submit="Invite" onSubmit={async (v) => { setLink(await api('/brand/team', v)); q.reload(); }} fields={[{ name: 'email', label: 'Their email', type: 'email', required: true }]} />
          {link && <p className="note">{link.emailed ? 'Invitation emailed. You can also send them this link:' : 'Send them this link. It works for 7 days, only with that email address:'}<br /><code style={{ wordBreak: 'break-all' }}>{link.link}</code></p>}
        </Card>
      )}
      <Card title="Your team">
        <Load q={q}>{(rows) => <Table rows={rows} empty="No one else yet." columns={[
          ['Email', (m) => m.email], ['Status', (m) => <Badge status={m.status === 'active' ? 'active' : m.expired ? 'failed' : 'pending'} label={m.status === 'active' ? 'In the team' : m.expired ? 'Invitation expired' : 'Invited'} />],
          ['', (m) => owner && <Act label="Remove" kind="danger" confirm={`Remove ${m.email}?`} run={() => api(`/brand/team/${m.id}`, undefined, 'DELETE')} then={q.reload} />],
        ]} />}</Load>
      </Card>
    </>
  );
}

function Bills() {
  const q = useData('/brand/invoices');
  return (
    <Card title="Tax invoices and credit notes">
      <Load q={q}>{(rows) => <Invoices rows={rows} />}</Load>
    </Card>
  );
}

/* ---------- The portal ---------- */

const NeedsCompany = () => (
  <Card title="Add your company first">
    <p className="quiet">This page opens after your company is added, or after you send your first video.</p>
    <p className="buttons"><button className="btn small primary" onClick={() => go('company')}>Add company</button><button className="btn small" onClick={() => go('promote')}>Promote a video</button></p>
  </Card>
);

export default function BrandPortal() {
  const [page, part] = useRoute();
  const [payment, setPayment] = useState<string | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const invite = query.get('invite');
    if (invite) window.localStorage.setItem(INVITE, invite);
    setPayment(query.get('payment'));
  }, []);
  const me = useLive('/brand/me');
  const brand = me.data?.brand;
  const owner = brand?.my_role !== 'member';
  const list = useLive<any[]>(brand ? '/brand/campaigns' : null);
  const campaigns = list.data ?? [];
  const offerRows = useLive<any[]>(brand ? '/brand/offers' : null);
  const offersWaiting = offerRows.data?.filter((o) => !o.expired && (o.status === 'countered' || o.status === 'accepted' || o.status === 'delivered')).length ?? 0;

  const groups: [string, NavItem[]][] = [
    ['', [{ id: 'home', label: 'Home', icon: 'home' }]],
    ['Work', [
      { id: 'promote', label: 'Promote a video', icon: 'upload' },
      { id: 'campaigns', label: 'Campaigns', icon: 'campaigns', waiting: campaigns.filter(FILTERS[1][2]).length },
      { id: 'new', label: 'New campaign', icon: 'add' },
    ]],
    ['Direct offers', [
      { id: 'creators', label: 'Find creators', icon: 'people' },
      { id: 'offers', label: 'Offers', icon: 'enquiries', waiting: offersWaiting },
    ]],
    ['Account', [
      { id: 'credits', label: 'Credits', icon: 'plans' },
      ...(brand && owner ? [{ id: 'invoices', label: 'Invoices', icon: 'money' }] : []),
      ...(brand && owner ? [{ id: 'developers', label: 'Developers', icon: 'link' }] : []),
      { id: 'company', label: 'Company', icon: 'company' },
      { id: 'team', label: 'Team', icon: 'people' },
    ]],
  ];

  const gate = (screen: React.ReactNode) => (me.data ? (brand ? screen : <NeedsCompany />) : <Load q={me}>{() => null}</Load>);
  // Someone with no company yet starts with the one form they need.
  const home = (
    <Load q={me}>{({ brand: b }) => (b
      ? <Load q={list}>{(rows) => <Home campaigns={rows} brand={b} owner={owner} />}</Load>
      : <><div className="welcome"><h2>Get your video seen</h2><p>Send one video. We reply with a price before anything is charged.</p></div>
        <div className="two"><div><Promote /></div><div><BrandGuide /></div></div></>)}</Load>
  );
  const screens: Record<string, [string, string, React.ReactNode]> = {
    home: ['Home', 'Your results and what needs you.', home],
    promote: ['Promote a video', 'One form: your video, where it goes and your budget.', <Promote key="promote" />],
    campaigns: part ? ['Campaign', 'Price, videos and results.', gate(<Campaign key={part} id={Number(part)} owner={owner} />)] : ['Campaigns', 'Everything you have sent us.', gate(<Campaigns key="all" />)],
    creators: ['Find creators', 'Creators who want direct offers from brands.', gate(<FindCreators key="creators" owner={owner} />)],
    offers: part ? ['Offer', 'One offer to a creator.', gate(<OffersScreen key={part} role="brand" part={part} />)] : ['Offers', 'Offers you sent to creators.', gate(<OffersScreen key="offers" role="brand" part="" />)],
    new: ['New campaign', 'For a detailed brief with dates and rules.', gate(<NewCampaign key="new" />)],
    credits: ['Credits', 'Credits pay for making video versions.', gate(<Credits key="credits" owner={owner} />)],
    developers: ['Developers', 'API keys for your own programs.', gate(<Developers key="developers" />)],
    invoices: ['Invoices', 'Tax invoices for money we received.', gate(<Bills key="invoices" />)],
    company: ['Company', 'Who we invoice and contact.', <Company key="company" />],
    team: ['Team', 'People who can work on your campaigns.', gate(<Members key="team" owner={owner} />)],
  };
  const [title, help, screen] = screens[page] ?? screens.home;
  const notice = (
    <>
      <JoinTeam />
      {payment === 'received' && <p className="note" role="status">Payment received.</p>}
      {payment === 'not-confirmed' && <p className="note warn" role="status">We could not confirm that payment. If money left your account, contact us.</p>}
    </>
  );
  return <Shell tag="Brand" path="/brand" groups={groups} page={screens[page] ? page : 'home'} title={title} help={help} notice={notice}>{screen}</Shell>;
}
