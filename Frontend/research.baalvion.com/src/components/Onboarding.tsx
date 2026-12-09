'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { offers, type Offer } from '@/lib/api';
import { fmtDate, money } from '@/lib/format';
import { useAuth } from './Auth';
import { LocaleSwitcher, useI18n } from './I18n';

/* A short, skippable set-up after sign-up. The answers only decide what we put in front of you first; nothing is locked behind them. */

export interface Profile {
  role: string | null; experience: string | null; focuses: string[]; channel_name: string | null; niche: string | null; country: string | null; about: string | null;
  onboarded: boolean; skipped: boolean; suggested_plan: string | null;
}
interface PlanInfo { plan: string; name: string; period_end: string | null; access: { source?: string; ends_at?: string } | null }

const ROLES: [string, string][] = [['creator', 'Creator / YouTuber'], ['manager', 'Channel manager'], ['agency', 'Agency or network'], ['editor', 'Editor / team member'], ['brand', 'Brand or marketer'], ['other', 'Other']];
const EXPERIENCE: [string, string][] = [['new', 'I am just starting out'], ['growing', 'I post regularly and want to grow'], ['established', 'I run an established channel'], ['unsure', 'Not sure yet']];
const FOCUSES: [string, string, string][] = [
  ['keywords', 'Find topics and keywords', 'See which ideas small channels win with.'],
  ['titles', 'Titles and hooks', 'AI help with titles, descriptions and outlines.'],
  ['analytics', 'My channel numbers', 'Real views and subscribers from YouTube Analytics.'],
  ['protection', 'Policy and copyright checks', 'Catch risks before you publish.'],
  ['planning', 'Plan and schedule videos', 'A calendar and checklist from idea to published.'],
  ['brand_deals', 'Brand deals and invoices', 'Track deals, send invoices, share a media kit.'],
  ['team', 'Work with a team', 'Invite editors and approve work.'],
];
const STEPS = 5;

export function Onboarding() {
  const router = useRouter();
  const { status } = useAuth();
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Profile | null>(null);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => { if (status === 'out') router.replace('/login?next=%2Fwelcome'); }, [status, router]);
  useEffect(() => { document.body.classList.add('in-app'); return () => document.body.classList.remove('in-app'); }, []);
  useEffect(() => {
    if (status !== 'in') return;
    authed<Profile>('/api/account/profile').then(setP, () => setP({ role: null, experience: null, focuses: [], channel_name: null, niche: null, country: null, about: null, onboarded: false, skipped: false, suggested_plan: null }));
    authed<PlanInfo>('/api/account/plan').then(setPlan, () => setPlan(null));
  }, [status]);
  useEffect(() => {
    if (!p?.suggested_plan) return;
    offers().then((o) => setOffer(o.plans.find((x) => x.id === p.suggested_plan) ?? null), () => setOffer(null));
  }, [p?.suggested_plan]);

  if (!p) return <div className="ob"><div className="ob-main"><div className="skeleton" style={{ height: 320 }} /></div></div>;

  const save = async (patch: Record<string, unknown>) => {
    setBusy(true); setProblem('');
    try { setP(await authed<Profile>('/api/account/profile', { method: 'PUT', body: JSON.stringify(patch) })); return true; }
    catch (e) { setProblem(e instanceof Error ? e.message : 'We could not save that. Please try again.'); return false; }
    finally { setBusy(false); }
  };
  const next = async (patch: Record<string, unknown>) => { if (await save(patch)) setStep((s) => s + 1); };
  const leave = async (patch: Record<string, unknown>) => { if (await save(patch)) router.replace('/dashboard'); };
  const toggle = (f: string) => setP({ ...p, focuses: p.focuses.includes(f) ? p.focuses.filter((x) => x !== f) : [...p.focuses, f] });
  const price = offer?.prices.find((x) => x.interval === 'month' && x.buyable);

  return (
    <div className="ob">
      <div className="ob-main">
        <Link href="/" className="ob-brand">Baalvion <span>Research</span></Link>
        <LocaleSwitcher />
        <div className="ob-dots" role="progressbar" aria-label={t('ob.progress')} aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1}>
          {Array.from({ length: STEPS }, (_, i) => <i key={i} className={i === step ? 'on' : i < step ? 'done' : ''} />)}
        </div>
        <p className="muted ob-kicker">{step < 3 ? 'Let’s customise your experience' : step === 3 ? 'Your plan' : 'Set up your channel profile'}</p>

        {step === 0 && (
          <fieldset className="ob-card"><legend><h1>{t('ob.role')}</h1></legend>
            {ROLES.map(([v, l]) => <label key={v} className="ob-opt"><input type="radio" name="role" checked={p.role === v} onChange={() => setP({ ...p, role: v })} />{l}</label>)}
            <button className="btn btn-primary ob-go" disabled={!p.role || busy} onClick={() => next({ role: p.role })}>{t('common.continue')}</button>
          </fieldset>
        )}
        {step === 1 && (
          <fieldset className="ob-card"><legend><h1>{t('ob.experience')}</h1></legend>
            {EXPERIENCE.map(([v, l]) => <label key={v} className="ob-opt"><input type="radio" name="exp" checked={p.experience === v} onChange={() => setP({ ...p, experience: v })} />{l}</label>)}
            <button className="btn btn-primary ob-go" disabled={!p.experience || busy} onClick={() => next({ experience: p.experience })}>{t('common.continue')}</button>
          </fieldset>
        )}
        {step === 2 && (
          <fieldset className="ob-card"><legend><h1>{t('ob.focus')}</h1><p className="muted">{t('ob.focusHint')}</p></legend>
            {FOCUSES.map(([v, l, d]) => <label key={v} className="ob-opt"><input type="checkbox" checked={p.focuses.includes(v)} onChange={() => toggle(v)} /><span>{l}<small>{d}</small></span></label>)}
            <button className="btn btn-primary ob-go" disabled={busy} onClick={() => next({ focuses: p.focuses })}>{t('common.continue')}</button>
          </fieldset>
        )}
        {step === 3 && (
          <div className="ob-card">
            <h1>{offer ? `${offer.name} fits what you chose` : 'Here is where you start'}</h1>
            {plan?.access && <p className="ob-note good">Your free access is already running: you are on <b>{plan.name}</b>{plan.period_end ? ` until ${fmtDate(plan.period_end, { day: 'numeric', month: 'long' })}` : ''}. Nothing to enter, no card needed.</p>}
            {plan && !plan.access && <p className="ob-note">You are on the <b>{plan.name}</b> plan.</p>}
            {offer && (
              <>
                <ul className="ob-list">{offer.highlights.slice(0, 5).map((h) => <li key={h}>{h}</li>)}</ul>
                <p className="muted">{price ? <>{offer.name} costs {money(price.amount_minor, price.currency)} a month, once your free access ends. </> : null}You can change plan or cancel any time.</p>
              </>
            )}
            <button className="btn btn-primary ob-go" disabled={busy} onClick={() => setStep(4)}>{t('common.continue')}</button>
            <Link href="/pricing" className="btn ob-skip" target="_blank">Compare plans</Link>
          </div>
        )}
        {step === 4 && (
          <div className="ob-card">
            <h1>{t('ob.channel')}</h1>
            <p className="muted">Optional. This tailors your suggestions; you can change it any time.</p>
            <label className="ob-field">Channel name<input value={p.channel_name ?? ''} maxLength={120} placeholder="e.g. Fay Travels" onChange={(e) => setP({ ...p, channel_name: e.target.value })} /></label>
            <label className="ob-field">Topic or niche<input value={p.niche ?? ''} maxLength={60} placeholder="e.g. budget travel" onChange={(e) => setP({ ...p, niche: e.target.value })} /></label>
            <label className="ob-field">Country (two letters)<input value={p.country ?? ''} maxLength={2} placeholder="IN" onChange={(e) => setP({ ...p, country: e.target.value.toUpperCase() })} /></label>
            <label className="ob-field">About<textarea rows={3} maxLength={500} value={p.about ?? ''} placeholder="What your channel is about" onChange={(e) => setP({ ...p, about: e.target.value })} /></label>
            <div className="ob-row">
              <button className="btn btn-primary ob-go" disabled={busy} onClick={() => leave({ channel_name: p.channel_name || null, niche: p.niche || null, country: p.country?.length === 2 ? p.country : null, about: p.about || null, finish: true })}>{t('common.continue')}</button>
              <button className="btn ob-skip" disabled={busy} onClick={() => leave({ finish: true })}>{t('common.skip')}</button>
            </div>
            <p className="note">To see your real numbers, connect your YouTube channel from the dashboard. We only ask for read access.</p>
          </div>
        )}
        {problem && <p role="alert" className="alert bad">{problem}</p>}
        {step < 3 && <button className="ob-later" onClick={() => leave({ skip: true })}>{t('ob.skipAll')}</button>}
      </div>

      <aside className="ob-side" aria-hidden="true">
        <div className="ob-panel">
          <h2>What you get with Baalvion Research</h2>
          <ul>
            <li><b>Keyword opportunities</b> from real YouTube results, scored for small channels.</li>
            <li><b>Your own numbers</b> from YouTube Analytics, read-only.</li>
            <li><b>Policy checks</b> before you publish, with a record you can keep.</li>
            <li><b>A planner and brand-deal tracker</b> in one place.</li>
          </ul>
          <small>No search volumes or competitor traffic are shown, because we do not have them.</small>
        </div>
      </aside>
    </div>
  );
}
