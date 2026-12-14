'use client';
import { useEffect, useState } from 'react';
import { api, useData } from '@/lib/client';
import { count, day, PLATFORM_NAMES, rupees } from '@/lib/site';
import { Act, Form, Load, Notifications, Table, VideoFile } from '@/components/ui';
import { Badge, Card, go, many, NavItem, PlatformBars, Shell, Stats, Todo, Todos, two, useLive, useRoute } from '@/components/kit';

const platforms = Object.entries(PLATFORM_NAMES);
const changed = () => window.dispatchEvent(new Event('ctm:changed'));
const KYC: Record<string, string> = { none: 'Not sent', submitted: 'Being checked', verified: 'Verified', rejected: 'Not accepted' };

function Profile() {
  const q = useData('/creator/me');
  return (
    <Load q={q}>{({ profile: p }) => (
      <Card title={p ? 'Your profile' : 'Create your profile'} help={p ? undefined : 'You need it before you can join campaigns.'}
        action={p && <Badge status={p.status} label={p.status === 'active' ? 'Account active' : 'Account suspended'} />}>
        <Form submit="Save profile" done="Profile saved." onSubmit={async (v) => { await api('/creator/me', v, 'PUT'); q.reload(); changed(); }} fields={[
          { name: 'display_name', label: 'Creator name', required: true, value: p?.display_name },
          { name: 'handle', label: 'Handle (shown to brands)', required: true, value: p?.handle },
          { name: 'email', label: 'Contact email', type: 'email', required: true, value: p?.email },
          { name: 'phone', label: 'Phone (optional)', type: 'tel', value: p?.phone },
          { name: 'country', label: 'Country (two letters, such as IN)', required: true, value: p?.country ?? 'IN' },
          { name: 'language', label: 'Main content language', required: true, value: p?.language },
          { name: 'categories', label: 'Categories', type: 'multi', options: ['Fashion', 'Beauty', 'Food', 'Electronics', 'Lifestyle', 'Home', 'Gaming', 'Education'], value: p?.categories },
          { name: 'adult', label: 'I am 18 or older.', type: 'check', value: Boolean(p) },
          { name: 'accept_terms', label: 'I accept the creator terms, reward policy, content policy and privacy policy (see the links on the public site).', type: 'check', value: Boolean(p) },
        ]} />
      </Card>
    )}</Load>
  );
}

/** Sign in on the platform itself; we never see the password. */
function Connections({ reload }: { reload: () => void }) {
  const q = useData('/creator/social');
  const outcome = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('connect') : null;
  const done = () => { q.reload(); reload(); changed(); };
  return (
    <Card title="Connect for posting" help="Connected accounts can receive campaign videos, and their view counts are read for you. Instagram needs a Business or Creator account, and Facebook needs a Page.">
      {outcome === 'connected' && <p className="note">Your account is connected.</p>}
      {outcome === 'failed' && <p className="note bad">The account was not connected. Please try again.</p>}
      <Load q={q}>{(s) => (
        <Table rows={Object.entries(s).map(([platform, x]: [string, any]) => ({ id: platform, platform, ...x }))} empty="" columns={[
          ['Platform', (r) => <strong>{PLATFORM_NAMES[r.platform]}</strong>],
          ['Account', (r) => r.account ?? <Badge status="none" label={r.available ? 'Not connected' : 'Not open yet'} />],
          ['', (r) => (r.account
            ? <Act label="Disconnect" kind="danger" confirm={`Disconnect your ${PLATFORM_NAMES[r.platform]} account?`} run={() => api(`/creator/social/${r.platform}`, undefined, 'DELETE')} then={done} />
            : r.available && <Act label="Connect" kind="primary" run={async () => { window.location.href = (await api(`/creator/social/${r.platform}/connect`, {})).url; }} />)],
        ]} />
      )}</Load>
      {q.data?.facebook?.pages?.length > 1 && (
        <label>Facebook Page to post to
          <select value={q.data.facebook.page_id} onChange={(e) => api('/creator/social/facebook/page', { page_id: e.target.value }, 'PUT').then(done).catch((err) => window.alert(err.message))}>
            {q.data.facebook.pages.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
    </Card>
  );
}

function Accounts() {
  const q = useData('/creator/accounts');
  return (
    <>
      <Connections reload={q.reload} />
      <Card title="Your accounts">
        <Load q={q}>{(rows) => <Table rows={rows} empty="No social accounts added yet." columns={[
          ['Platform', (a) => <strong>{PLATFORM_NAMES[a.platform]}</strong>],
          ['Account', (a) => <a href={a.url} rel="noreferrer" target="_blank">{a.url}</a>],
          ['Status', (a) => (a.status === 'pending' ? <>Put <code>{a.check_code}</code> in your public bio. We will check it.</> : <Badge status={a.status} />)],
        ]} />}</Load>
      </Card>
      <Card title="Add an account" help="Where connecting is not open yet, add the profile link and we confirm it with a code in your bio.">
        <Form submit="Add account" onSubmit={async (v) => { await api('/creator/accounts', v); q.reload(); changed(); }} fields={[
          { name: 'platform', label: 'Platform', type: 'select', options: platforms },
          { name: 'url', label: 'Public profile link', type: 'url', required: true },
        ]} />
      </Card>
    </>
  );
}

function Campaigns() {
  const q = useData('/creator/campaigns');
  const [open, setOpen] = useState<number>();
  const reload = () => { q.reload(); changed(); };
  return (
    <Load q={q}>{(rows) => rows.length === 0 ? <Card><p className="quiet">No campaigns are open right now. New ones appear here.</p></Card> : (
      <div className="cards wide">{rows.map((c: any) => (
        <article className="panel" key={c.id}>
          <div className="head">
            <div><h2>{c.brand}: {c.title}</h2><p>{c.objective}</p></div>
            <Badge status={c.my_status ?? (c.status === 'active' ? 'open' : 'none')} label={c.my_status ? ({ applied: 'Applied', accepted: 'You are in', rejected: 'Not accepted' } as Record<string, string>)[c.my_status] : c.status === 'active' ? 'Open' : 'Opening soon'} />
          </div>
          <p className="rate">{rupees(c.rate_paise_per_million)} <span className="sub">per 10,00,000 verified views</span></p>
          <p className="sub">{c.platforms.map((p: string) => PLATFORM_NAMES[p]).join(', ')} · {day(c.starts_at)} to {day(c.ends_at)} · Label every post {c.disclosure_tag}</p>
          <p className="buttons"><button className="btn small" onClick={() => setOpen(open === c.id ? undefined : c.id)}>{open === c.id ? 'Hide brief' : 'View brief and rules'}</button></p>
          {open === c.id && (
            <div>
              <p style={{ whiteSpace: 'pre-wrap' }}>{c.brief}</p>
              <p><strong>Allowed edits:</strong> {c.allowed_edits || 'Not specified'}<br /><strong>Do not claim:</strong> {c.prohibited_claims || 'Not specified'}<br />
                <strong>Dispute window:</strong> {c.settle_days} days after completion</p>
              {c.asset_url && <p><a href={c.asset_url} target="_blank" rel="noreferrer">Campaign video and assets</a></p>}
              {!c.my_status && <Form submit="Apply" onSubmit={async (v) => { await api(`/creator/campaigns/${c.id}/apply`, v); reload(); }}
                fields={[
                  { name: 'accept_campaign_terms', label: 'I accept these campaign rules.', type: 'check' },
                  { name: 'allow_auto_post', label: 'You may post this campaign’s approved videos to my connected accounts for me (optional). I can turn this off any time.', type: 'check' },
                ]} />}
              {c.my_status && c.my_status !== 'rejected' && (
                <p>Automatic posting: <strong>{c.auto_post ? 'allowed' : 'off'}</strong>{' '}
                  <Act label={c.auto_post ? 'Turn off' : 'Allow'} confirm={c.auto_post ? undefined : 'Allow this campaign’s approved videos to be posted publicly to your connected accounts?'}
                    run={() => api(`/creator/campaigns/${c.id}/auto-post`, { enabled: !c.auto_post }, 'PUT')} then={q.reload} /></p>
              )}
              {c.my_status === 'accepted' && c.status === 'active' && (
                <>
                  <h3>Submit your published video</h3>
                  <Form submit="Submit post" done="Submitted for review. Track it under My posts." onSubmit={async (v) => { await api(`/creator/campaigns/${c.id}/posts`, v); changed(); }} fields={[
                    { name: 'platform', label: 'Platform', type: 'select', options: platforms.filter(([k]) => c.platforms.includes(k)) },
                    { name: 'url', label: 'Video link', type: 'url', required: true },
                    { name: 'published_at', label: 'Date published', type: 'date', required: true },
                    { name: 'disclosed', label: `The post is labelled ${c.disclosure_tag}.`, type: 'check' },
                  ]} />
                </>
              )}
            </div>
          )}
        </article>
      ))}</div>
    )}</Load>
  );
}

/** TikTok asks for the creator's own choice of who can see each post. */
function TikTokPost({ version, done }: { version: any; done: () => void }) {
  const [options, setOptions] = useState<{ nickname: string; privacy: string[] }>();
  const [error, setError] = useState<string>();
  useEffect(() => { api('/creator/social/tiktok/options').then(setOptions).catch((e) => setError(e.message)); }, []);
  if (error) return <p className="note bad">{error}</p>;
  if (!options) return <p className="muted" role="status">Asking TikTok…</p>;
  const names: Record<string, string> = { PUBLIC_TO_EVERYONE: 'Everyone', MUTUAL_FOLLOW_FRIENDS: 'Friends', FOLLOWER_OF_CREATOR: 'Followers' };
  return (
    <Form submit="Post to TikTok" done="Posted." onSubmit={async (v) => { await api(`/creator/queue/${version.id}/post/tiktok`, v); done(); }} fields={[
      { name: 'title', label: 'Title', required: true, value: version.hook },
      { name: 'privacy', label: 'Who can see it', type: 'select', options: [['', 'Choose…'], ...options.privacy.map((p) => [p, names[p] ?? p] as [string, string])], required: true },
      { name: 'confirm', label: `Post to ${options.nickname} as branded content. By posting I agree to TikTok’s Branded Content Policy and Music Usage Confirmation.`, type: 'check' },
    ]} />
  );
}

function Videos() {
  const queue = useData('/creator/queue');
  const campaigns = useData('/creator/campaigns');
  const reload = () => { queue.reload(); campaigns.reload(); changed(); };
  return (
    <>
      <Load q={campaigns}>{(rows) => {
        const mine = rows.filter((c: any) => c.my_status === 'accepted' && c.status === 'active');
        return mine.length === 0 ? null : (
          <Card title="Get a video to post" help="We give you a ready version. It is yours to post for a short time.">
            <p className="buttons">{mine.map((c: any) => <Act key={c.id} label={`Get a video from ${c.brand}: ${c.title}`} kind="primary" run={() => api(`/creator/campaigns/${c.id}/claim`, {})} then={reload} />)}</p>
          </Card>
        );
      }}</Load>
      <Load q={queue}>{(d) => (
        <>
          {d.videos.length === 0 && <Card><p className="quiet">You have no videos waiting. Join a campaign, then ask for a video here.</p></Card>}
          {d.videos.map((v: any) => (
            <Card key={v.id} title={`${v.campaign}: ${v.hook}`} help={`Post within ${d.hold_hours} hours. Label it ${v.disclosure_tag}.${v.caption ? ` Suggested caption: ${v.caption}` : ''}`}>
              <VideoFile id={v.id} />
              {v.platforms.filter((p: string) => d.connections[p]?.available && d.connections[p].account).map((p: string) => (
                <div key={p}>
                  <h3 style={{ marginTop: 18 }}>Post to your {PLATFORM_NAMES[p]}</h3>
                  {p === 'tiktok' ? <TikTokPost version={v} done={reload} /> : (
                    <Form submit={`Post to ${PLATFORM_NAMES[p]}`} done="Posted." onSubmit={async (values) => { await api(`/creator/queue/${v.id}/post/${p}`, values); reload(); }} fields={[
                      { name: 'title', label: 'Title', required: true, value: v.hook },
                      { name: 'confirm', label: `Post this video publicly to ${d.connections[p].account}, marked as paid promotion.`, type: 'check' },
                    ]} />
                  )}
                </div>
              ))}
              <h3 style={{ marginTop: 18 }}>Posted it yourself?</h3>
              <Form submit="Send the link" done="Submitted for review." onSubmit={async (values) => { await api(`/creator/campaigns/${v.campaign_id}/posts`, { ...values, version_id: v.id }); reload(); }} fields={[
                { name: 'platform', label: 'Platform', type: 'select', options: platforms.filter(([k]) => v.platforms.includes(k)) },
                { name: 'url', label: 'Video link', type: 'url', required: true },
                { name: 'published_at', label: 'Date published', type: 'date', required: true },
                { name: 'disclosed', label: `The post is labelled ${v.disclosure_tag}.`, type: 'check' },
              ]} />
            </Card>
          ))}
        </>
      )}</Load>
    </>
  );
}

function Posts() {
  const q = useData('/creator/posts');
  const disputes = useData('/creator/disputes');
  const [report, setReport] = useState<{ post: any; kind: 'views' | 'dispute' }>();
  return (
    <>
      <Card title="Your posts" help="Only checked views earn a reward.">
        <Load q={q}>{(rows) => <Table rows={rows} empty="No videos submitted yet." columns={[
          ['Campaign', (p) => two(p.campaign, <a href={p.url} target="_blank" rel="noreferrer">{PLATFORM_NAMES[p.platform]}</a>)],
          ['Review', (p) => <><Badge status={p.status} />{p.review_note && <div className="sub">{p.review_note}</div>}</>],
          ['Verified views', (p) => (p.verified_views == null ? 'None yet' : two(count(p.verified_views), `checked ${day(p.verified_at)}`))],
          ['Waiting', (p) => (p.pending_views == null ? '' : count(p.pending_views))],
          ['Reward', (p) => <strong>{rupees(p.earned_paise)}</strong>],
          ['', (p) => p.status !== 'rejected' && <>
            <button className="btn small" onClick={() => setReport({ post: p, kind: 'views' })}>Report views</button>{' '}
            <button className="btn small" onClick={() => setReport({ post: p, kind: 'dispute' })}>Dispute</button>
          </>],
        ]} />}</Load>
      </Card>
      {report && (
        <Card key={`${report.kind}${report.post.id}`} title={`${report.kind === 'views' ? 'Report views' : 'Raise a dispute'}: ${report.post.campaign}`}
          action={<button className="btn small" onClick={() => setReport(undefined)}>Close</button>}>
          {report.kind === 'views' ? (
            <Form submit="Send for checking" done="Received. It counts after our team checks it." onSubmit={async (v) => { await api(`/creator/posts/${report.post.id}/views`, v); q.reload(); }} fields={[
              { name: 'views', label: 'Views shown by the platform now', type: 'number', required: true },
              { name: 'evidence_url', label: 'Link to a screenshot of the platform analytics', type: 'url', required: true },
            ]} />
          ) : (
            <Form submit="Send dispute" done="Dispute sent." onSubmit={async (v) => { await api('/creator/disputes', { ...v, post_id: report.post.id }); disputes.reload(); }}
              fields={[{ name: 'message', label: 'What is wrong?', type: 'textarea', required: true }]} />
          )}
        </Card>
      )}
      <Card title="Disputes">
        <Load q={disputes}>{(rows) => <Table rows={rows} empty="No disputes." columns={[
          ['Raised', (d) => day(d.created_at)], ['Message', (d) => d.message], ['Status', (d) => <Badge status={d.status} />], ['Answer', (d) => d.resolution ?? ''],
        ]} />}</Load>
      </Card>
    </>
  );
}

function Earnings() {
  const q = useData('/creator/earnings');
  return (
    <Load q={q}>{(e) => (
      <>
        <Stats items={[
          ['Payable now', rupees(e.payable_paise), `A payout needs at least ${rupees(e.min_payout_paise)}`],
          ['Approved', rupees(e.approved_paise), 'Payable after the dispute window'],
          ['Being paid', rupees(e.processing_paise), ''],
          ['Paid', rupees(e.paid_paise), ''],
        ]} />
        <Card title="Not yet checked" help="An estimate from views still waiting to be confirmed. It can change.">
          <p className="rate">{rupees(e.estimated_unverified_paise)}</p>
        </Card>
        <Card title="Payout history">
          <Table rows={e.payouts} empty="No payouts yet." columns={[
            ['Date', (p) => day(p.created_at)], ['Amount', (p) => rupees(p.amount_paise)], ['Tax deducted', (p) => rupees(p.tds_paise)],
            ['To you', (p) => <strong>{rupees(p.amount_paise - p.tds_paise)}</strong>], ['Status', (p) => <Badge status={p.status} />], ['Reference', (p) => p.reference ?? ''],
          ]} />
        </Card>
      </>
    )}</Load>
  );
}

function Payout({ kyc, hint }: { kyc: string; hint?: string }) {
  return (
    <Card title="Payout details" help="Stored encrypted. Saving new details sends them for checking again. Payouts are made in Indian rupees."
      action={<Badge status={kyc} label={KYC[kyc]} />}>
      {hint && <p className="quiet">Now saved: {hint}</p>}
      <Form submit="Save payout details" done="Saved. Our finance team will check them." onSubmit={async (v) => { await api('/creator/payout-details', v, 'PUT'); changed(); }} fields={[
        { name: 'legal_name', label: 'Legal name on the account', required: true },
        { name: 'method', label: 'How to pay you', type: 'select', options: [['upi', 'UPI (India)'], ['bank', 'Bank account (India)'], ['international', 'Bank account outside India']] },
        { name: 'upi_id', label: 'UPI ID' },
        { name: 'account_number', label: 'Account number (India)' },
        { name: 'ifsc', label: 'IFSC (India)' },
        { name: 'iban', label: 'IBAN or account number (outside India)' },
        { name: 'swift', label: 'SWIFT / BIC (outside India)' },
        { name: 'pan', label: 'PAN (India)' },
      ]} />
    </Card>
  );
}

/* ---------- Home ---------- */

function Home({ profile, campaigns, queue }: { profile: any; campaigns: any[]; queue: number }) {
  const reach = useData('/creator/reach');
  const earnings = useData('/creator/earnings');
  const accounts = useData('/creator/accounts');
  const open = campaigns.filter((c) => !c.my_status);
  const mine = campaigns.filter((c) => c.my_status === 'accepted' && c.status === 'active');
  const todo: Todo[] = [];
  if (accounts.data && accounts.data.length === 0) todo.push({ key: 'add', to: 'accounts', label: 'Add a social account', help: 'You need one to join a campaign.' });
  const unchecked = accounts.data?.filter((a: any) => a.status === 'pending').length ?? 0;
  if (unchecked) todo.push({ key: 'bio', to: 'accounts', label: 'Put your code in your bio', help: 'We check it, then the account can be used.', n: unchecked });
  if (queue) todo.push({ key: 'queue', to: 'videos', label: 'Videos ready for you to post', help: 'Post them before the time runs out.', n: queue });
  if (open.length) todo.push({ key: 'open', to: 'campaigns', label: 'Campaigns you can join', help: 'Read the brief and apply.', n: open.length });
  if (mine.length && !queue) todo.push({ key: 'get', to: 'videos', label: 'Get a video to post', help: many(mine.length, 'campaign') + ' you are in is running.' });
  if (['none', 'rejected'].includes(profile.kyc_status) && earnings.data?.approved_paise > 0) todo.push({ key: 'kyc', to: 'payout', label: 'Add your payout details', help: 'You cannot be paid without them.' });
  return (
    <>
      <Notifications />
      <Stats items={[
        ['Verified views', reach.data ? count(reach.data.verified) : '…', reach.data ? many(reach.data.posts, 'post') : ''],
        ['Payable now', earnings.data ? rupees(earnings.data.payable_paise) : '…', earnings.data ? `${rupees(earnings.data.approved_paise)} approved` : ''],
        ['Paid to you', earnings.data ? rupees(earnings.data.paid_paise) : '…', 'all time'],
        ['Campaigns you are in', count(campaigns.filter((c) => c.my_status === 'accepted').length), many(open.length, 'campaign') + ' open to join'],
      ]} />
      <Todos items={todo} />
      <Card title="Your views by platform" help="Reported is what the platform says. Checked is what our team confirmed.">
        <Load q={reach}>{(r) => <PlatformBars reach={r} />}</Load>
      </Card>
    </>
  );
}

/* ---------- The portal ---------- */

const NeedsProfile = () => (
  <Card title="Create your profile first">
    <p className="quiet">This page opens after your profile is saved.</p>
    <p className="buttons"><button className="btn small primary" onClick={() => go('profile')}>Create profile</button></p>
  </Card>
);

export default function CreatorPortal() {
  const [page] = useRoute();
  // Platforms send people back with ?connect=; show them their accounts.
  useEffect(() => { if (new URLSearchParams(window.location.search).has('connect') && !window.location.hash) go('accounts'); }, []);
  const me = useLive('/creator/me');
  const profile = me.data?.profile;
  const campaigns = useLive<any[]>(profile ? '/creator/campaigns' : null);
  const queue = useLive(profile ? '/creator/queue' : null);
  const waiting = queue.data?.videos.length ?? 0;

  const groups: [string, NavItem[]][] = [
    ['', [{ id: 'home', label: 'Home', icon: 'home' }]],
    ['Work', [
      { id: 'campaigns', label: 'Campaigns', icon: 'campaigns', waiting: campaigns.data?.filter((c) => !c.my_status).length },
      { id: 'videos', label: 'My videos', icon: 'video', waiting },
      { id: 'posts', label: 'My posts', icon: 'posts' },
    ]],
    ['Money', [{ id: 'earnings', label: 'Earnings', icon: 'money' }, { id: 'payout', label: 'Payout details', icon: 'security' }]],
    ['Account', [{ id: 'accounts', label: 'Social accounts', icon: 'link' }, { id: 'profile', label: 'Profile', icon: 'user' }]],
  ];

  const gate = (screen: React.ReactNode) => (me.data ? (profile ? screen : <NeedsProfile />) : <Load q={me}>{() => null}</Load>);
  // Someone new starts with the profile form.
  const home = (
    <Load q={me}>{({ profile: p }) => (p
      ? <Load q={campaigns}>{(rows) => <Home profile={p} campaigns={rows} queue={waiting} />}</Load>
      : <><div className="welcome"><h2>Get paid to post</h2><p>Create your profile, add your accounts and join a campaign.</p></div><Profile /></>)}</Load>
  );
  const screens: Record<string, [string, string, React.ReactNode]> = {
    home: ['Home', 'What needs you, and what you have earned.', home],
    campaigns: ['Campaigns', 'Campaigns you can join and the ones you are in.', gate(<Campaigns key="campaigns" />)],
    videos: ['My videos', 'Ready versions for you to post.', gate(<Videos key="videos" />)],
    posts: ['My posts', 'Your published videos, their views and rewards.', gate(<Posts key="posts" />)],
    earnings: ['Earnings', 'What is approved, payable and paid.', gate(<Earnings key="earnings" />)],
    payout: ['Payout details', 'Where we send your money.', gate(<Payout key="payout" kyc={profile?.kyc_status} hint={profile?.payout_hint} />)],
    accounts: ['Social accounts', 'The accounts you post from.', gate(<Accounts key="accounts" />)],
    profile: ['Profile', 'Your details.', <Profile key="profile" />],
  };
  const [title, help, screen] = screens[page] ?? screens.home;
  return <Shell tag="Creator" path="/creator" groups={groups} page={screens[page] ? page : 'home'} title={title} help={help}>{screen}</Shell>;
}
