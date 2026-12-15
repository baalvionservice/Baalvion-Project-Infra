'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { useAuth } from './Auth';
import { CopyButton } from './CopyButton';

const REF_KEY = 'bv_research_ref';

/** Remembers a referral code from the sign-up link (…/signup?ref=CODE) until the person is signed in and verified. Nothing is sent before then. */
export function rememberReferral(search: string) {
  const code = new URLSearchParams(search).get('ref')?.trim().toUpperCase();
  if (code && /^[A-Z0-9]{4,12}$/.test(code)) { try { localStorage.setItem(REF_KEY, code); } catch { /* storage blocked: the code is simply not kept */ } }
}

/** Mounted once in the layout: when a verified person has a remembered code, it is applied once and forgotten. */
export function ReferralClaim() {
  const { status, verified } = useAuth();
  useEffect(() => {
    if (status !== 'in' || !verified) return;
    let code: string | null = null;
    try { code = localStorage.getItem(REF_KEY); } catch { return; }
    if (!code) return;
    // A refused or already-used code must not be retried on every page.
    const forget = () => { try { localStorage.removeItem(REF_KEY); } catch { /* ignore */ } };
    authed('/api/account/referrals/claim', { method: 'POST', body: JSON.stringify({ code }) }).then(forget, forget);
  }, [status, verified]);
  return null;
}

export interface Access { source: 'trial' | 'referral' | 'coupon' | 'admin'; ends_at: string; remaining_ms: number; expiring_soon: boolean; after: 'free'; limits_after: { saved: number; tracked: number; connected: number; ai_credits: number } }
const SOURCE: Record<Access['source'], string> = { trial: 'Welcome trial', referral: 'Referral reward', coupon: 'Promo code', admin: 'Granted by support' };

function left(ms: number) {
  const h = Math.floor(ms / 3_600_000);
  if (h >= 48) return `${Math.floor(h / 24)} days ${h % 24} hours`;
  if (h >= 1) return `${h} hour${h === 1 ? '' : 's'} ${Math.floor((ms % 3_600_000) / 60_000)} min`;
  return `${Math.max(1, Math.floor(ms / 60_000))} min`;
}

/** The free-Pro banner shown on the plan page: what you have, until when, and what changes after. */
export function AccessBanner({ access }: { access: Access }) {
  const limitsAfter = access.limits_after;
  return (
    <div role="status" className={`alert${access.expiring_soon ? ' bad' : ''}`} style={{ marginTop: 18 }}>
      <div>
      <b>{SOURCE[access.source]}: Pro access for {left(access.remaining_ms)} more</b> (until {new Date(access.ends_at).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}).
      <br />
      When it ends you move to the Free plan: {limitsAfter.saved} saved keywords, {limitsAfter.tracked} tracked channels, {limitsAfter.connected} connected channel{limitsAfter.connected === 1 ? '' : 's'}{limitsAfter.ai_credits > 0 ? ` and ${limitsAfter.ai_credits} AI credits a month` : '. AI tools are part of the Pro plans'}.
      Everything you saved stays; if you are over a Free limit you keep what you have but cannot add more.
      {access.expiring_soon && <p style={{ marginTop: 10 }}><b>{access.remaining_ms < 24 * 3_600_000 ? 'Last day of Pro access.' : 'Pro access ends in under two days.'}</b> Choose a plan to keep the AI tools and the higher limits. <Link className="btn btn-primary btn-sm" href="/plan">Choose a plan</Link></p>}
      </div>
    </div>
  );
}

interface Referrals {
  code: string; link: string; reward_days: number; max_rewards: number; rewards_left: number;
  counts: { pending: number; rewarded: number };
  items: { id: number; status: 'pending' | 'rewarded' | 'not_counted'; joined_at: string; rewarded_at: string | null }[];
}
const STATUS = { pending: 'Joined, waiting for them to save a keyword', rewarded: 'Reward given', not_counted: 'Not counted' } as const;

export function ReferralCard() {
  const [data, setData] = useState<Referrals | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { authed<Referrals>('/api/account/referrals').then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Could not load referrals.')); }, []);
  if (error) return <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>;
  if (!data) return <div className="skeleton" style={{ height: 120, marginTop: 24 }} />;
  return (
    <section aria-labelledby="ref-h" style={{ marginTop: 36 }}>
      <h2 id="ref-h" style={{ fontSize: 22 }}>Invite a creator, get {data.reward_days} Pro days</h2>
      <p className="note" style={{ marginTop: 6 }}>
        When someone joins with your link, verifies their email and saves their first keyword, you get {data.reward_days} extra Pro days.
        Up to {data.max_rewards} rewards per person. Referring yourself or accounts from the same network does not count.
      </p>
      <p style={{ marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="input" readOnly value={data.link} aria-label="Your referral link" style={{ flex: '1 1 280px' }} onFocus={(e) => e.currentTarget.select()} />
        <CopyButton text={data.link} label="Copy link" />
      </p>
      <div className="tiles" style={{ marginTop: 14 }}>
        <div className="tile"><small>Rewards earned</small><b>{data.counts.rewarded}</b></div>
        <div className="tile"><small>Waiting</small><b>{data.counts.pending}</b></div>
        <div className="tile"><small>Rewards left</small><b>{data.rewards_left}</b></div>
      </div>
      {data.items.length > 0 ? (
        <ul style={{ marginTop: 14, paddingLeft: 18 }}>
          {data.items.map((i) => <li key={i.id}>{new Date(i.joined_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: {STATUS[i.status]}</li>)}
        </ul>
      ) : <p className="note" style={{ marginTop: 14 }}>No one has joined with your link yet. Share it with a creator friend.</p>}
    </section>
  );
}

export function CouponBox({ onRedeemed }: { onRedeemed: () => void }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await authed<{ days: number }>('/api/account/coupons/redeem', { method: 'POST', body: JSON.stringify({ code }) });
      setMsg({ ok: true, text: `${r.days} Pro day${r.days === 1 ? '' : 's'} added.` }); setCode(''); onRedeemed();
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : 'Could not use that code.' }); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={redeem} aria-labelledby="coupon-h" style={{ marginTop: 36 }}>
      <h2 id="coupon-h" style={{ fontSize: 22 }}>Have a promo code?</h2>
      <p style={{ marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter code" aria-label="Promo code" maxLength={40} style={{ flex: '1 1 220px' }} autoComplete="off" />
        <button className="btn" disabled={busy || code.trim().length < 3}>{busy ? 'Checking…' : 'Apply'}</button>
      </p>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`alert${msg.ok ? '' : ' bad'}`} style={{ marginTop: 10 }}>{msg.text}</p>}
    </form>
  );
}

interface Grant { id: number; source: string; ends_at: string }

/** For someone back on the Free plan after free days ran out: what they keep and what Pro adds. Nothing is shown to people who never had free days or who are paying. */
export function TrialEnded({ onFree, limits }: { onFree: boolean; limits: Access['limits_after'] | null }) {
  const [ended, setEnded] = useState<Grant | null>(null);
  useEffect(() => {
    if (!onFree) return;
    authed<Grant[]>('/api/account/grants').then((g) => setEnded((Array.isArray(g) ? g : []).filter((x) => new Date(x.ends_at).getTime() < Date.now()).sort((a, b) => b.ends_at.localeCompare(a.ends_at))[0] ?? null), () => setEnded(null));
  }, [onFree]);
  if (!onFree || !ended) return null;
  return (
    <section className="dcard" role="status" aria-label="Your free days have ended">
      <header><h2>Your free Pro days ended on {new Date(ended.ends_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</h2></header>
      <p><b>You keep:</b> everything you saved and your connected channel, with the Free plan{limits ? ` (${limits.saved} saved keywords, ${limits.tracked} tracked channels, ${limits.connected} connected channel${limits.connected === 1 ? '' : 's'})` : ''}.</p>
      <p><b>Pro adds:</b> the AI tools (title ideas, 30-day plan, coach, thumbnail review, clip finding) and higher limits.</p>
      <p><Link className="btn btn-primary btn-sm" href="/plan">See the Pro plans</Link></p>
    </section>
  );
}
