'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { baalvion } from '@/lib/baalvion';
import { NICHE_GROUPS } from '@/lib/media/content';
import { action, card, field, words } from '@/components/media/dashboard';
import { DashboardShell, SignInPrompt, useTab } from '@/components/media/DashboardShell';
import { DocumentUpload } from '@/components/media/DocumentUpload';
import { TermsBanner } from '@/components/media/TermsBanner';
import { LANGUAGES, PAYOUT_CURRENCIES, countryOptions, currencyLabel, guessLanguage, guessTimeZone, languageLabel, timeZones } from '@/components/media/locale';
import { Agreements, Assets, Cases, Channels, Earnings } from './Business';
import { PayoutDetails } from './PayoutDetails';
import { Academy, Referrals } from './Growth';
import { Home } from './Home';
import { Invitations } from './Invitations';
import { MediaKit } from './MediaKit';
import { Schedule } from './Schedule';
import { YouTubeConnect } from './YouTubeConnect';

const TABS = [
  ['home', 'Home'], ['profile', 'Profile'], ['kit', 'Media kit'], ['channels', 'Channels'], ['invitations', 'Invitations'], ['schedule', 'Schedule'],
  ['earnings', 'Earnings'], ['agreements', 'Agreements'], ['rights', 'Rights'], ['documents', 'Documents'], ['learn', 'Learn and refer'],
].map(([key, label]) => ({ key, label }));

/** What an approved applicant sent us, used to fill the form the first time. */
type Application = Pick<Profile, 'display_name' | 'channel_url'>;

interface Profile {
  display_name: string;
  email: string;
  channel_url: string;
  niche: string | null;
  country: string | null;
  timezone: string | null;
  language: string | null;
  payout_currency: string | null;
  bio: string | null;
  listed_consent: boolean;
  announcement_emails: boolean;
  relationship: string;
  status: string;
  has_manager: boolean;
}

export default function StudioPage() {
  const { currentUser, loading } = useAuth();
  const [data, setData] = useState<{ user_id: string; profile: Profile | null; application: Application | null } | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (loading || !currentUser) return;
    baalvion.get('/media-creators/me').then(
      (res) => setData(res.data.data),
      () => setFailed(true),
    );
  }, [loading, currentUser]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    setMessage('Saving…');
    try {
      const res = await baalvion.put('/media-creators/me', {
        display_name: text('display_name'),
        email: text('email'),
        channel_url: text('channel_url'),
        niche: text('niche'),
        country: text('country'),
        timezone: text('timezone'),
        language: text('language'),
        payout_currency: text('payout_currency'),
        bio: text('bio'),
        listed_consent: form.get('listed_consent') === 'on',
        announcement_emails: form.get('announcement_emails') === 'on',
      });
      const first = !data?.profile;
      setData((current) => current && { ...current, profile: res.data.data });
      setMessage('Saved.');
      // The form is replaced by the dashboard on the first save, so say it there.
      if (first) setNotice(res.data.data.status === 'applied' ? 'Application received. Now fill in your Media kit: our team reads it when they review you.' : 'Profile saved. Next, fill in your Media kit.');
    } catch {
      setMessage('Could not save. Check the fields and try again.');
    }
  }

  const profile = data?.profile;
  const prefill = profile ?? data?.application;
  // Built once: about 250 countries and 400 time zones, named in the reader's own language.
  const countries = useMemo(() => countryOptions(), []);
  const zones = useMemo(() => timeZones(), []);
  const [chosen, open] = useTab('home');
  // Google sends the creator back with a code in the address; show the screen that handles it.
  const [fromGoogle, setFromGoogle] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('code')) setFromGoogle(true);
  }, []);
  const tab = fromGoogle ? 'channels' : TABS.some((t) => t.key === chosen) ? chosen : 'home';

  const form = data && (
    <form onSubmit={onSubmit} className={`${card} space-y-4 text-sm font-medium`}>
      <h2 className="text-2xl">Your profile</h2>
      <label className="block">
        Creator or channel name
        <input name="display_name" required minLength={2} maxLength={120} defaultValue={prefill?.display_name} className={field} />
      </label>
      <label className="block">
        Contact email
        <input name="email" type="email" required maxLength={255} defaultValue={profile?.email ?? currentUser?.email} className={field} />
      </label>
      <label className="block">
        Channel link
        <input name="channel_url" type="url" required placeholder="https://" defaultValue={prefill?.channel_url} className={field} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          Niche
          <select name="niche" defaultValue={profile?.niche ?? ''} className={field}>
            <option value="">Choose</option>
            {NICHE_GROUPS.map((group) => (
              <optgroup key={group.name} label={group.name}>
                {group.niches.map((n) => <option key={n.slug} value={n.name}>{n.name}</option>)}
              </optgroup>
            ))}
            <option value="Other">Other</option>
          </select>
        </label>
        <label className="block">
          Country
          <select name="country" defaultValue={profile?.country ?? ''} className={field}>
            <option value="">Choose</option>
            {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        <label className="block">
          Time zone
          <select name="timezone" defaultValue={profile?.timezone ?? guessTimeZone()} className={field}>
            {zones.map((zone) => <option key={zone} value={zone}>{zone.replaceAll('_', ' ')}</option>)}
          </select>
        </label>
        <label className="block">
          Main language of your videos
          <select name="language" defaultValue={profile?.language ?? guessLanguage()} className={field}>
            {[...new Set([...(profile?.language ? [profile.language] : []), ...LANGUAGES])].map((tag) => <option key={tag} value={tag}>{languageLabel(tag)}</option>)}
          </select>
        </label>
        <label className="block">
          Get paid in
          <select name="payout_currency" defaultValue={profile?.payout_currency ?? ''} className={field}>
            <option value="">Choose later</option>
            {PAYOUT_CURRENCIES.map((code) => <option key={code} value={code}>{currencyLabel(code)}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-slate-500">We record earnings in the currency the money arrives in, and pay out in these currencies today.</span>
        </label>
      </div>
      <label className="block">
        About your channel
        <textarea name="bio" rows={4} maxLength={1000} defaultValue={profile?.bio ?? ''} className={field} />
      </label>
      <label className="flex items-start gap-2 font-normal">
        <input name="listed_consent" type="checkbox" defaultChecked={profile?.listed_consent} className="mt-1" />
        <span>Brands on Baalvion Media may see my name, channel, niche, description and media kit (platforms, figures, audience and prices), never my contact details. I can switch this off at any time.</span>
      </label>
      <label className="flex items-start gap-2 font-normal">
        <input name="announcement_emails" type="checkbox" defaultChecked={profile?.announcement_emails ?? true} className="mt-1" />
        <span>Email me announcements from Baalvion Media Network. They always appear on your dashboard either way.</span>
      </label>
      <button className={action}>{profile ? 'Save profile' : data.application ? 'Confirm profile' : 'Apply'}</button>
      <p role="status" className="font-normal text-slate-600">{message}</p>
    </form>
  );

  return (
    <DashboardShell
      title={profile?.display_name ?? 'Creator dashboard'}
      intro={profile ? `Creator dashboard · ${words(profile.status)}` : data ? 'Complete your profile to apply.' : undefined}
      tabs={profile ? TABS : undefined}
      tab={tab}
      onTab={(key) => { setFromGoogle(false); setNotice(''); open(key); }}
      message={notice}
    >
      {!loading && !currentUser && <SignInPrompt to="/studio" why="to see your dashboard." />}
      {failed && <p role="alert">We could not load your dashboard. Please try again later.</p>}
      {currentUser && !data && !failed && <p className="text-slate-500">Loading…</p>}

      {data && (
        <>
          <TermsBanner />
          {currentUser && !currentUser.isVerified && (
            <p className="rounded-lg bg-amber-100 px-4 py-3 text-sm">
              <b>Confirm your email address first.</b> Open the link we sent you, then sign in again. This lets us match an application you already made.
            </p>
          )}
          {!profile && form}
          {profile && tab === 'home' && (
            <Home status={profile.status} managed={profile.relationship === 'managed'} hasManager={profile.has_manager} accountId={data.user_id} open={open} />
          )}
          {profile && tab === 'profile' && form}
          {profile && tab === 'kit' && <MediaKit />}
          {profile && tab === 'channels' && (<><Channels /><YouTubeConnect /></>)}
          {profile && tab === 'invitations' && <Invitations />}
          {profile && tab === 'schedule' && <Schedule />}
          {profile && tab === 'earnings' && (<><Earnings timeZone={profile.timezone} /><PayoutDetails /></>)}
          {profile && tab === 'agreements' && <Agreements />}
          {profile && tab === 'rights' && (<><Cases /><Assets /></>)}
          {profile && tab === 'documents' && <DocumentUpload kinds={['identity', 'ownership']} />}
          {profile && tab === 'learn' && (<><Academy /><Referrals /></>)}
          <p className="text-sm text-slate-500">Private channel statistics, such as revenue and watch time, are not available yet.</p>
        </>
      )}
    </DashboardShell>
  );
}
