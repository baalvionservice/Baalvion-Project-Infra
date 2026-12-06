'use client';

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { fetchData, sendData, type Me } from '@/lib/api';
import { askText, confirmAction, toast } from './ui/feedback';
import { ResearchApplications } from './ResearchApplications';
import { Alert, Badge, Empty, Loading, PageHeader, RefreshButton, Segmented, title } from './ui/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
const TABS = ['applications', 'overview', 'people', 'plans', 'countries', 'free access', 'coupons', 'risk signals', 'ai and providers', 'feedback', 'switches'] as const;
type Tab = (typeof TABS)[number];

const digits = (currency: string) => new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
const money = (minor: number | null | undefined, currency: string) => (minor == null ? '—' : new Intl.NumberFormat('en', { style: 'currency', currency }).format(minor / 10 ** digits(currency)));
const toMinor = (major: string, currency: string) => Math.round(Number(major) * 10 ** digits(currency));
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

function Figures({ items }: { items: [string, ReactNode][] }) {
  return <div className="figures section">{items.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>;
}
function Grid({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  if (!rows.length) return <p className="muted">{empty ?? 'Nothing to show.'}</p>;
  return (
    <div className="tablecard section"><table>
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

/** Loads one admin endpoint and shows it; shared by the read-only tabs. */
function useLoad<T = any>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { setError(''); fetchData<T>(path).then(setData, (e) => setError(e instanceof Error ? e.message : 'Could not load this.')); }, [path]);
  useEffect(() => { load(); }, [load]);
  return { data, error, load };
}

function Overview() {
  const { data, error, load } = useLoad('research/admin/overview');
  const health = useLoad('research/health');
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Loading />;
  const h = health.data;
  return (
    <>
      <p className="muted">Last {data.window_days} days. Counts come from what Baalvion recorded; nothing is estimated.</p>
      <Figures items={[['People seen', data.people_seen], ['On free access now', data.active_free_grants], ['Connected channels', `${data.connections.channels} (${data.connections.people} people)`], ['Waiting list', h?.waitlist ?? '—']]} />
      <section className="block"><h3>Revenue recorded</h3>
        <Grid head={['Currency', 'Payments', 'Collected']} rows={data.revenue_by_currency.map((r: any) => [r.currency, r.payments, money(r.minor, r.currency)])} empty="No payments recorded yet." />
        <p className="muted">{data.note}</p></section>
      <section className="block"><h3>Subscriptions</h3>
        <Grid head={['Status', 'People']} rows={data.subscriptions_by_status.map((s: any) => [<Badge key="b" value={s.status} />, s.n])} empty="No paid subscriptions yet." /></section>
      <section className="block"><h3>Paid plans in use</h3>
        <Grid head={['Plan', 'Status', 'People']} rows={data.on_paid_plans.map((s: any) => [s.plan, <Badge key="b" value={s.status} />, s.n])} empty="Nobody is on a paid plan." /></section>
      <section className="block"><h3>New-account trials</h3>
        <Grid head={['Outcome', 'People']} rows={data.trials_started.map((t: any) => [title(t.outcome), t.n])} empty="No trials started in this period." /></section>
      {h && <section className="block"><h3>Last 24 hours</h3><Figures items={[['Fresh searches', h.last_24h.fresh_searches], ['AI calls', h.last_24h.ai_calls], ['AI failures', h.last_24h.ai_failures], ['Suspended accounts', h.people.suspended]]} /></section>}
      <p className="muted">Support tickets, the audit log and staff roles have their own screens: <a href="#support">Support desk</a>, <a href="#audit">Audit log</a>, <a href="#team">Team and roles</a>.</p>
      <RefreshButton onClick={() => { load(); health.load(); }} />
    </>
  );
}

function People({ canManage }: { canManage: boolean }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<any[] | null>(null);
  const [open, setOpen] = useState<any>(null);
  const [error, setError] = useState('');
  const [catalog, setCatalog] = useState<any>(null);
  const search = useCallback(() => { setError(''); fetchData<any[]>(`research/users?q=${encodeURIComponent(q)}`).then(setRows, (e) => setError(e.message)); }, [q]);
  useEffect(() => { search(); fetchData('research/billing/catalog').then(setCatalog, () => undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const look = (id: string) => fetchData(`research/users/${encodeURIComponent(id)}`).then(setOpen, (e) => setError(e.message));
  const act = async (fn: () => Promise<unknown>, done: string, id: string) => { try { await fn(); toast(done); await look(id); search(); } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); } };
  if (!canManage) return <Empty icon="lock" title="Needs the research manage permission">Looking up a person is limited to people who can manage research accounts.</Empty>;
  return (
    <>
      <form className="toolbar" onSubmit={(e: FormEvent) => { e.preventDefault(); search(); }}>
        <input aria-label="Find a person by account ID" placeholder="Account ID" value={q} onChange={(e) => setQ(e.target.value)} maxLength={64} />
        <button className="primary">Find</button>
      </form>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows && <Grid head={['Account', 'Plan', 'Saved', 'Tracked', 'Channels', 'Status', '']} rows={rows.map((r) => [r.user_id, r.plan, r.saved, r.tracked, r.connected, r.blocked ? <Badge key="b" value="blocked" /> : '', <button key="o" onClick={() => look(r.user_id)}>Open</button>])} empty="Nobody matches." />}
      {open && (
        <section className="block">
          <h3>{open.user_id} · {open.plan_name}{open.via ? ` (free: ${open.via})` : ''}</h3>
          <Figures items={[['Plan ends', when(open.period_end)], ['AI credits this month', open.ai_credits_this_month], ['Channels', open.connected_channels], ['Trial', open.trial ? title(open.trial.outcome) : '—']]} />
          {open.suspended && <Alert tone="warn">Suspended since {when(open.suspended.since)}: {open.suspended.reason}</Alert>}
          {open.subscription && <p>Subscription: <Badge value={open.subscription.status} /> {open.subscription.plan} {open.subscription.interval ? `· ${open.subscription.interval}ly` : ''} {open.subscription.currency ? `· ${money(open.subscription.amount_minor, open.subscription.currency)}` : ''}{open.subscription.cancelling ? ' · ending at period end' : ''}{open.subscription.failure_reason ? ` · ${open.subscription.failure_reason}` : ''}</p>}
          <h4>Payments</h4>
          <Grid head={['When', 'Plan', 'Amount', 'Status']} rows={open.payments.map((p: any) => [when(p.at), p.plan ?? '—', money(p.amount_minor, p.currency), p.status === 'failed' ? `Failed: ${p.failure_reason ?? ''}` : title(p.status)])} empty="No payments." />
          <h4>Free access</h4>
          <Grid head={['Source', 'Days', 'From', 'Until', 'Note']} rows={open.free_access.map((g: any) => [g.source, g.days, when(g.starts_at), when(g.ends_at), g.note ?? ''])} empty="None." />
          <p className="muted">Referrals made: {open.referrals_made.map((r: any) => `${r.n} ${r.status}`).join(', ') || 'none'}. {open.note}</p>
          <div className="toolbar">
            <select aria-label="Set plan" defaultValue="" onChange={async (e) => { const plan = e.target.value; e.target.value = ''; if (plan && await confirmAction(`Set ${open.user_id} to ${plan}? This is recorded in the audit log.`, 'Set plan')) act(() => sendData('POST', `research/users/${encodeURIComponent(open.user_id)}/plan`, { plan, note: 'set from control center' }), 'Plan set', open.user_id); }}>
              <option value="" disabled>Set plan…</option>
              {['free', ...(catalog?.plans ?? []).map((p: any) => p.id)].map((p: string) => <option key={p}>{p}</option>)}
            </select>
            <button onClick={async () => { const d = await askText('Give free Pro days', 'Days (1 to 90)', { required: true, confirm: 'Next' }); if (!d) return; const note = await askText('Why?', 'Reason for the record', { required: true, confirm: 'Give days' }); if (note) act(() => sendData('POST', `research/users/${encodeURIComponent(open.user_id)}/grant-days`, { days: Number(d), note }), 'Days given', open.user_id); }}>Give free days</button>
            {open.suspended
              ? <button onClick={() => act(() => sendData('POST', `research/users/${encodeURIComponent(open.user_id)}/unblock`, {}), 'Reinstated', open.user_id)}>Reinstate</button>
              : <button onClick={async () => { const reason = await askText('Suspend this account', 'Reason (the person is locked out of research features)', { required: true, confirm: 'Suspend' }); if (reason) act(() => sendData('POST', `research/users/${encodeURIComponent(open.user_id)}/block`, { reason }), 'Suspended', open.user_id); }}>Suspend</button>}
          </div>
        </section>
      )}
    </>
  );
}

const LIMITS = ['saved', 'tracked', 'connect', 'aiCredits', 'freshPerHour', 'riskChecks', 'workspaces', 'seats', 'plannerItems', 'businessDeals'] as const;

function Plans({ canManage }: { canManage: boolean }) {
  const cat = useLoad('research/billing/catalog');
  const subs = useLoad('research/billing/subscriptions');
  const pays = useLoad('research/billing/payments');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<any>, done: string) => { setBusy(true); setError(''); try { const r = await fn(); toast(r?.sync_error ? `Saved, but not for sale yet: ${r.sync_error}` : done); cat.load(); } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); } };
  if (cat.error) return <Alert>{cat.error}</Alert>;
  if (!cat.data) return <Loading />;
  const { plans, prices, payments_configured } = cat.data;

  async function savePlan(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const limits = Object.fromEntries(LIMITS.map((k) => [k, Number(f.get(k))]));
    const highlights = String(f.get('highlights') ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
    await run(() => sendData('POST', `research/billing/plans/${id}`, { name: String(f.get('name')), active: f.get('active') === 'on', recommended: f.get('recommended') === 'on', limits, highlights }), 'Plan saved');
  }
  async function addPrice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const currency = String(f.get('currency')).toUpperCase();
    await run(() => sendData('POST', 'research/billing/prices', { plan_id: String(f.get('plan_id')), interval: String(f.get('interval')), currency, amount_minor: toMinor(String(f.get('amount')), currency) }), 'Price saved');
  }

  return (
    <>
      {!payments_configured && <Alert tone="warn">Razorpay keys are not set on the service, so prices can be saved but not sold.</Alert>}
      {error && <Alert>{error}</Alert>}
      <p className="muted">Every number here is read live; nothing is fixed in code. Limits are whole numbers: 0 switches that feature off for the plan, and there is no unlimited. Changing a price makes a new Razorpay plan for new sign-ups; people already subscribed keep what they agreed to.</p>
      {plans.map((p: any) => (
        <form key={p.id} className="block" onSubmit={(e) => savePlan(e, p.id)}>
          <h3>{p.name} <small className="muted">({p.id})</small> {!p.active && <Badge value="blocked" />}</h3>
          <div className="inlineform">
            <label>Name<input name="name" defaultValue={p.name} required minLength={2} maxLength={40} disabled={!canManage} /></label>
            {LIMITS.map((k) => <label key={k}>{title(k.replace(/([A-Z])/g, ' $1').toLowerCase())}<input name={k} type="number" min={0} step={1} defaultValue={p.limits[k]} required disabled={!canManage} /></label>)}
          </div>
          <label>Highlights, one per line<textarea name="highlights" rows={3} defaultValue={(p.highlights ?? []).join('\n')} disabled={!canManage} /></label>
          <label><input type="checkbox" name="active" defaultChecked={p.active} disabled={!canManage} /> On sale</label>
          <label><input key={String(p.recommended)} type="checkbox" name="recommended" defaultChecked={p.recommended} disabled={!canManage} /> Show as &quot;Recommended&quot; on the pricing page (one plan at a time)</label>
          {canManage && <p><button className="primary" disabled={busy}>Save {p.name}</button></p>}
        </form>
      ))}
      <section className="block"><h3>Prices</h3>
        <Grid head={['Plan', 'Period', 'Currency', 'Price', 'For sale', '']} rows={prices.map((x: any) => [x.plan_id, x.interval === 'year' ? 'Yearly' : 'Monthly', x.currency, money(x.amount_minor, x.currency), x.synced && x.active ? <Badge key="s" value="on" /> : x.active ? <Badge key="s" value="pending" /> : <Badge key="s" value="blocked" />,
          canManage ? <span key="a">{!x.synced && <button disabled={busy} onClick={() => run(() => sendData('POST', `research/billing/prices/${x.id}/sync`, {}), 'Synced')}>Retry sync</button>} <button disabled={busy} onClick={() => run(() => sendData('POST', `research/billing/prices/${x.id}/active`, { active: !x.active }), x.active ? 'Switched off' : 'Switched on')}>{x.active ? 'Switch off' : 'Switch on'}</button></span> : '']) } empty="No prices yet. Add one below; a plan without a price cannot be bought." />
        {canManage && (
          <form className="inlineform" onSubmit={addPrice}>
            <select name="plan_id" aria-label="Plan" required defaultValue="">{<option value="" disabled>Plan</option>}{plans.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <select name="interval" aria-label="Period" defaultValue="month"><option value="month">Monthly</option><option value="year">Yearly</option></select>
            <input name="currency" aria-label="Currency code" placeholder="INR, USD, EUR…" maxLength={3} minLength={3} required style={{ textTransform: 'uppercase' }} />
            <input name="amount" aria-label="Price in main units" placeholder="Price, e.g. 499.00" type="number" min="1" step="0.01" required />
            <button className="primary" disabled={busy}>Save price</button>
          </form>
        )}
        <p className="muted">Enter the price in the currency&apos;s main unit (rupees, dollars). It is stored in the smallest unit and never converted to another currency.</p>
      </section>
      <section className="block"><h3>Subscriptions</h3>
        <Grid head={['Account', 'Plan', 'Status', 'Billing', 'Period ends', 'Notes']} rows={(subs.data ?? []).map((s: any) => [s.user_id, s.plan, <Badge key="b" value={s.status} />, s.currency ? `${money(s.amount_minor, s.currency)} / ${s.interval}` : '—', when(s.period_end), [s.cancelling ? 'ending' : '', s.next_plan ? `next: ${s.next_plan}` : '', s.failure_reason ?? ''].filter(Boolean).join(' · ')])} empty="No paid subscriptions." /></section>
      <section className="block"><h3>Recent payments</h3>
        <Grid head={['When', 'Account', 'Plan', 'Amount', 'Status']} rows={(pays.data ?? []).slice(0, 50).map((p: any) => [when(p.occurred_at), p.user_id, p.plan ?? '—', money(p.amount_minor, p.currency), p.status === 'failed' ? `Failed: ${p.failure_reason ?? ''}` : title(p.status)])} empty="No payments recorded." /></section>
    </>
  );
}

const SETTING_LABELS: Record<string, string> = {
  trial_days: 'New-account trial (days, 0 = off)', trial_max_per_network: 'Trials one network may start in 30 days', referral_reward_days: 'Referral reward (days)', referral_max_rewards: 'Rewarded referrals per person',
  referral_claim_window_days: 'Days a new person has to enter a referral code', referral_max_per_network: 'Referred sign-ups from one network per referrer', max_free_horizon_days: 'Most free days that can be stacked ahead',
  coupon_max_per_user: 'Coupons one account may use', billing_grace_days: 'Days a failed renewal keeps the plan',
};

function FreeAccess({ canManage }: { canManage: boolean }) {
  const st = useLoad('research/settings');
  const [status, setStatus] = useState('');
  const refs = useLoad(`research/referrals${status ? `?status=${status}` : ''}`);
  const [error, setError] = useState('');
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = Object.fromEntries(Object.keys(SETTING_LABELS).map((k) => [k, Number(f.get(k))]));
    try { await sendData('POST', 'research/settings', body); toast('Rules saved'); st.load(); setError(''); } catch (err) { setError(err instanceof Error ? err.message : 'Failed'); }
  }
  if (st.error) return <Alert>{st.error}</Alert>;
  if (!st.data) return <Loading />;
  return (
    <>
      <p className="muted">These rules apply straight away to new sign-ups and referrals. Days already given are not taken back. Every change is in the audit log.</p>
      {error && <Alert>{error}</Alert>}
      <form className="block" onSubmit={save}>
        <h3>Trial, referral and renewal rules</h3>
        <div className="inlineform">{Object.entries(SETTING_LABELS).map(([k, text]) => <label key={k}>{text}<input name={k} type="number" min={0} step={1} defaultValue={st.data[k]} required disabled={!canManage} /></label>)}</div>
        {canManage && <p><button className="primary">Save rules</button></p>}
      </form>
      <section className="block"><h3>Referrals</h3>
        <Segmented value={status} options={['pending', 'rewarded', 'rejected']} onChange={setStatus} />
        {refs.data && <><p className="muted">{refs.data.totals.map((t: any) => `${t.n} ${t.status}`).join(' · ') || 'No referrals yet.'}</p>
          <Grid head={['When', 'Referrer', 'New account', 'Status', 'Reason']} rows={refs.data.items.map((r: any) => [when(r.created_at), r.referrer_id, r.referee_id, <Badge key="b" value={r.status} />, r.reason ? title(r.reason) : ''])} empty="Nothing here." /></>}
      </section>
    </>
  );
}

function Coupons({ canManage }: { canManage: boolean }) {
  const list = useLoad('research/coupons');
  const [error, setError] = useState('');
  const [use, setUse] = useState<any>(null);
  const run = async (fn: () => Promise<any>, done: string) => { try { await fn(); toast(done); setError(''); list.load(); } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); } };
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    const kind = String(f.get('kind'));
    const body: any = { code: String(f.get('code')), kind, value: Number(f.get('value')), audience: String(f.get('audience')) };
    if (f.get('max')) body.max_redemptions = Number(f.get('max'));
    if (f.get('campaign')) body.campaign = String(f.get('campaign'));
    if (f.get('influencer')) body.influencer = String(f.get('influencer'));
    if (f.get('expires')) body.expires_at = new Date(String(f.get('expires'))).toISOString();
    await run(() => sendData('POST', 'research/coupons', body), 'Coupon created');
    form.reset();
  }
  if (list.error) return <Alert>{list.error}</Alert>;
  if (!list.data) return <Loading />;
  return (
    <>
      <p className="muted">Free-days codes give Pro days at once. Percent and fixed codes are applied at checkout through a Razorpay Offer: create the offer in the Razorpay dashboard, then paste its ID here. Without it the code cannot be used.</p>
      {error && <Alert>{error}</Alert>}
      {canManage && (
        <form className="block" onSubmit={create}><h3>New coupon</h3>
          <div className="inlineform">
            <input name="code" placeholder="Code, e.g. WELCOME20" required minLength={3} maxLength={40} pattern="[A-Za-z0-9_\-]+" aria-label="Code" />
            <select name="kind" aria-label="Kind" defaultValue="free_days"><option value="free_days">Free Pro days</option><option value="percent">Percent off</option><option value="fixed">Fixed amount off</option></select>
            <input name="value" type="number" min={1} step={1} placeholder="Days, percent or amount (minor units)" required aria-label="Value" />
            <select name="audience" aria-label="Who" defaultValue="anyone"><option value="anyone">Anyone</option><option value="new_users">New accounts only</option></select>
            <input name="max" type="number" min={1} placeholder="Max uses (optional)" aria-label="Max uses" />
            <input name="expires" type="date" aria-label="Expires" />
            <input name="campaign" placeholder="Campaign (optional)" maxLength={80} aria-label="Campaign" />
            <input name="influencer" placeholder="Influencer (optional)" maxLength={80} aria-label="Influencer" />
            <button className="primary">Create</button>
          </div></form>
      )}
      <Grid head={['Code', 'Kind', 'Value', 'Used', 'Audience', 'Expires', 'Offer', 'State', '']} rows={list.data.map((c: any) => [<b key="c">{c.code}</b>, title(c.kind), c.value, `${c.redeemed}${c.max_redemptions ? ` / ${c.max_redemptions}` : ''}`, title(c.audience), c.expires_at ? when(c.expires_at) : '—',
        c.kind === 'free_days' ? '—' : c.provider_offer_id ?? <Badge key="o" value="pending" />, <Badge key="s" value={c.active ? 'active' : 'blocked'} />,
        <span key="a"><button onClick={() => fetchData(`research/coupons/${c.id}/use`).then(setUse, (e) => setError(e.message))}>Usage</button>{canManage && <> <button onClick={() => run(() => sendData('POST', `research/coupons/${c.id}/active`, { active: !c.active }), c.active ? 'Switched off' : 'Switched on')}>{c.active ? 'Switch off' : 'Switch on'}</button>{c.kind !== 'free_days' && <> <button onClick={async () => { const id = await askText('Razorpay Offer ID', 'Starts with offer_', { required: true, confirm: 'Attach' }); if (id) run(() => sendData('POST', `research/coupons/${c.id}/offer`, { provider_offer_id: id.trim() }), 'Offer attached'); }}>Attach offer</button></>}</>}</span>])} empty="No coupons yet." />
      {use && <section className="block"><h3>{use.coupon.code}: {use.redemptions} used{use.remaining != null ? `, ${use.remaining} left` : ''}</h3>
        <p className="muted">{use.later_on_paid_plan} of those people are now on a paid plan.</p>
        <Grid head={['Account', 'When']} rows={use.items.slice(0, 50).map((i: any) => [i.user_id, when(i.at)])} empty="Not used yet." /></section>}
    </>
  );
}

function Risk() {
  const { data, error, load } = useLoad('research/admin/fraud');
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Loading />;
  return (
    <>
      <p className="muted">{data.note} Last {data.window_days} days.</p>
      <section className="block"><h3>Trial outcomes</h3><Grid head={['Outcome', 'Accounts']} rows={data.trial_outcomes.map((t: any) => [title(t.outcome), t.n])} empty="No trials in this period." /></section>
      <section className="block"><h3>Networks with three or more trial accounts</h3><Grid head={['Network (hash prefix)', 'Trial accounts', 'Refused']} rows={data.networks_with_many_trials.map((n: any) => [n.network, n.trial_accounts, n.refused])} empty="None." /></section>
      <section className="block"><h3>Referral outcomes</h3><Grid head={['Status', 'Reason', 'Count']} rows={data.referral_outcomes.map((r: any) => [<Badge key="b" value={r.status} />, r.reason ? title(r.reason) : '', r.n])} empty="No referrals." /></section>
      <section className="block"><h3>Referrers with three or more referrals</h3><Grid head={['Account', 'Referrals', 'Rewarded', 'Rejected']} rows={data.heavy_referrers.map((r: any) => [r.referrer_id, r.referrals, r.rewarded, r.rejected])} empty="None." /></section>
      <section className="block"><h3>Repeated failed payments</h3><Grid head={['Account', 'Failed payments']} rows={data.repeated_payment_failures.map((r: any) => [r.user_id, r.failed])} empty="None." /></section>
      <section className="block"><h3>Busiest coupons</h3><Grid head={['Code', 'Kind', 'Used in period', 'Used in total']} rows={data.busiest_codes.map((c: any) => [c.code, title(c.kind), c.recent, c.redeemed])} empty="No coupons." /></section>
      <p className="muted">Suspended accounts: {data.suspended_accounts}. Suspend a person from the People tab; tighten rules in Free access.</p>
      <RefreshButton onClick={load} />
    </>
  );
}

function AiAndProviders() {
  const ai = useLoad('research/admin/ai');
  const pr = useLoad('research/admin/providers');
  const ch = useLoad('research/admin/channels');
  const act = useLoad('research/admin/activity');
  if (ai.error || pr.error) return <Alert>{ai.error || pr.error}</Alert>;
  if (!ai.data || !pr.data) return <Loading />;
  const p = pr.data;
  const onoff = (v: boolean) => <Badge value={v ? 'configured' : 'pending'} />;
  return (
    <>
      <section className="block"><h3>Providers</h3>
        <Grid head={['Service', 'Status', 'Detail']} rows={[
          ['YouTube data', onoff(p.youtube.configured), `Today: ${p.youtube.quota.searches} of ${p.youtube.quota.search_budget} searches, ${p.youtube.quota.used} of ${p.youtube.quota.budget} units`],
          ['AI', onoff(p.ai.configured), `${p.ai.calls_24h} calls and ${p.ai.failures_24h} failures in 24 hours${p.ai.failure_rate != null ? ` (${p.ai.failure_rate}%)` : ''}`],
          ['Payments', onoff(p.payments.keys_present), `${p.payments.plans_for_sale ? 'Plans for sale' : 'No plans for sale'} · ${p.payments.failed_payments_7d} failed payments in 7 days · last webhook ${p.payments.last_webhook ? `${title(p.payments.last_webhook.type)} at ${when(p.payments.last_webhook.created_at)}` : 'never'}`],
          ['Channel connection (Google)', onoff(p.google_connect.configured), `${p.google_connect.channels_with_sync_notes} connected channels have a sync problem noted`],
        ]} />
        <p className="muted">{p.note}</p></section>
      <section className="block"><h3>AI use, last {ai.data.window_days} days</h3>
        <Grid head={['Feature', 'Calls', 'Failures', 'Credits used', 'Recorded cost (USD)']} rows={ai.data.by_feature.map((f: any) => [title(f.feature), f.calls, f.failures, f.credits, f.cost_usd.toFixed(4)])} empty="No AI use yet." />
        <h4>Most credits this month</h4>
        <Grid head={['Account', 'Credits', 'Calls']} rows={ai.data.top_users_this_month.map((u: any) => [u.user_id, u.credits, u.calls])} empty="None." />
        <h4>Why calls failed</h4>
        <Grid head={['Reason', 'Count']} rows={ai.data.failure_reasons.map((r: any) => [r.reason || 'No reason recorded', r.n])} empty="No failures." />
        <p className="muted">{ai.data.cost_note}</p></section>
      {ch.data && <section className="block"><h3>Connected channels</h3>
        <Figures items={[['Channels', ch.data.totals.channels], ['People', ch.data.totals.people], ['With revenue access', ch.data.totals.with_revenue_access]]} />
        <Grid head={['Last synced', 'Channels']} rows={ch.data.freshness.map((f: any) => [title(f.freshness), f.n])} empty="No channels connected." />
        <Grid head={['Account', 'Channel', 'Last synced', 'Note']} rows={ch.data.needs_attention.map((c: any) => [c.user_id, c.title, when(c.last_synced_at), c.last_sync_note ?? ''])} empty="Every connection synced recently." />
        <p className="muted">{ch.data.note}</p></section>}
      {act.data && <section className="block"><h3>Activity</h3>
        <Figures items={[['Active people, 7 days', act.data.active_people_7d], ['Active people, 30 days', act.data.active_people_30d]]} />
        <Grid head={['Day', 'AI calls', 'Saved keywords', 'Content checks', 'Deals']} rows={(act.data.daily.ai_calls as any[]).map((d: any) => [d.day, d.n, (act.data.daily.saved_keywords.find((x: any) => x.day === d.day)?.n ?? 0), (act.data.daily.content_checks.find((x: any) => x.day === d.day)?.n ?? 0), (act.data.daily.deals.find((x: any) => x.day === d.day)?.n ?? 0)])} empty="No activity recorded yet." />
        <p className="muted">{act.data.note}</p></section>}
      <RefreshButton onClick={() => { ai.load(); pr.load(); ch.load(); act.load(); }} />
    </>
  );
}

function Feedback() {
  const { data, error, load } = useLoad<{ items: { id: number; user_id: string; message: string; page: string | null; created_at: string }[] }>('research/feedback');
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Loading />;
  return (
    <>
      <p className="muted">What signed-in people sent from the Send feedback button on their dashboard. The sender is shown by account id only, never by email. Newest first, last 100.</p>
      <Grid head={['When', 'Page', 'Account', 'Message']} rows={data.items.map((f) => [when(f.created_at), f.page ?? '—', f.user_id, f.message])} empty="No feedback yet." />
      <RefreshButton onClick={load} />
    </>
  );
}

function Switches({ canManage }: { canManage: boolean }) {
  const { data, error, load } = useLoad<any[]>('research/features');
  const [err, setErr] = useState('');
  async function flip(f: any) {
    const note = f.on ? await askText(`Switch off: ${f.label}`, 'Why (for the audit log)', { required: true, confirm: 'Switch off' }) : 'switched back on';
    if (note === null || note === undefined || note === '') return;
    try { await sendData('POST', 'research/features', { [f.key]: !f.on, note }); toast(f.on ? 'Switched off' : 'Switched on'); setErr(''); load(); } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); }
  }
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Loading />;
  return (
    <>
      <p className="muted">A switch turns a feature off for everyone at once, for example during a provider outage. People see a clear &quot;switched off&quot; message. Their data is untouched, and cancelling, billing history, disconnecting a channel, export and deletion keep working. To limit a plan instead, change its limits under Plans.</p>
      {err && <Alert>{err}</Alert>}
      <Grid head={['Feature', 'State', '']} rows={data.map((f) => [f.label, <Badge key="b" value={f.on ? 'on' : 'blocked'} />, canManage ? <button key="a" onClick={() => flip(f)}>{f.on ? 'Switch off' : 'Switch on'}</button> : ''])} />
    </>
  );
}

function countryName(code: string | null) {
  if (!code) return 'Unknown';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code; } catch { return code; }
}

function Countries() {
  const [days, setDays] = useState('30');
  const { data, error, load } = useLoad(`research/billing/countries?days=${days}`);
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Loading />;
  return (
    <>
      {!data.lookup_ready && <Alert tone="warn">The country file is not set up on the server, so countries are not being detected and every currency is open to everyone.</Alert>}
      <p className="inlineform"><label>Period
        <select value={days} onChange={(e) => setDays(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last year</option></select>
      </label><RefreshButton onClick={load} /></p>
      <Grid head={['Country', 'Signed-in people', 'New', 'Applications', 'Started checkout', 'Paying now', 'Collected']}
        rows={data.countries.map((c: any) => [countryName(c.country), c.people, c.new_people, c.applications, c.started_checkout, c.paying, c.revenue.map((r: any) => money(r.minor, r.currency)).join(' · ') || '—'])}
        empty="No countries recorded yet." />
      <p className="muted">People and paying subscribers are totals; new people, applications and money are for the period. Applications use the country the person typed; everything else uses the country detected from their connection, which a VPN can change. Currencies are never added together.</p>
      <section className="block"><h3>Home-currency payments from foreign cards</h3>
        <Grid head={['When', 'Account', 'Country seen', 'Amount', 'Payment']} rows={data.foreign_cards.map((x: any) => [when(x.occurred_at), x.user_id, countryName(x.country), money(x.amount_minor, x.currency), x.provider_payment_id])} empty="None in this period." />
        <p className="muted">Nothing is cancelled automatically. Check these and decide.</p></section>
      <p className="muted"><a href="https://db-ip.com" rel="noopener noreferrer" target="_blank">IP Geolocation by DB-IP</a></p>
    </>
  );
}

export function ResearchControl({ me }: { me: Me }) {
  const [tab, setTab] = useState<Tab>(me.permissions.includes('research.manage') ? 'applications' : 'overview');
  const canManage = me.permissions.includes('research.manage');
  return (
    <>
      <PageHeader title="Research platform" description="People, plans and prices, free access, coupons, risk signals, AI and provider health, and feature switches for research.baalvion.com." />
      <nav className="tabs section" aria-label="Research platform sections">
        {TABS.filter((t) => t !== 'applications' || canManage).map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{title(t)}</button>)}
      </nav>
      {tab === 'applications' && canManage && <ResearchApplications />}
      {tab === 'overview' && <Overview />}
      {tab === 'people' && <People canManage={canManage} />}
      {tab === 'plans' && <Plans canManage={canManage} />}
      {tab === 'countries' && <Countries />}
      {tab === 'free access' && <FreeAccess canManage={canManage} />}
      {tab === 'coupons' && <Coupons canManage={canManage} />}
      {tab === 'risk signals' && <Risk />}
      {tab === 'ai and providers' && <AiAndProviders />}
      {tab === 'feedback' && <Feedback />}
      {tab === 'switches' && <Switches canManage={canManage} />}
    </>
  );
}
