'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { baalvion } from '@/lib/baalvion';
import { NICHE_GROUPS } from '@/lib/media/content';
import { DocumentUpload } from '@/components/media/DocumentUpload';
import { TermsBanner } from '@/components/media/TermsBanner';
import { Business } from './Business';
import { Academy, Referrals } from './Growth';
import { YouTubeConnect } from './YouTubeConnect';
import { Invitations } from './Invitations';

interface Profile {
  display_name: string;
  email: string;
  channel_url: string;
  niche: string | null;
  country: string | null;
  bio: string | null;
  listed_consent: boolean;
  relationship: string;
  status: string;
  has_manager: boolean;
}

const STEPS = ['applied', 'screening', 'approved', 'onboarding', 'active'];
const field = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900';
const card = 'rounded-3xl bg-white p-6 text-slate-900 md:p-8';

export default function StudioPage() {
  const { currentUser, loading } = useAuth();
  const [data, setData] = useState<{ user_id: string; profile: Profile | null } | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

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
        bio: text('bio'),
        listed_consent: form.get('listed_consent') === 'on',
      });
      setData((current) => current && { ...current, profile: res.data.data });
      setMessage('Saved.');
    } catch {
      setMessage('Could not save. Check the fields and try again.');
    }
  }

  const profile = data?.profile;
  const step = profile ? STEPS.indexOf(profile.status) : -1;

  return (
    <main id="main-content" className="min-h-[70vh] bg-[#121214] px-4 py-12 text-white">
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-4xl md:text-5xl">Creator dashboard</h1>

        {!loading && !currentUser && (
          <p>
            <Link href="/auth/login?redirect=/studio" className="underline">Sign in</Link> to see your dashboard.
          </p>
        )}
        {failed && <p role="alert">We could not load your dashboard. Please try again later.</p>}
        {currentUser && !data && !failed && <p className="text-zinc-400">Loading…</p>}

        {data && (
          <>
            <TermsBanner />
            <section className="rounded-3xl bg-primary p-6 md:p-8">
              {profile ? (
                <>
                  <p className="text-sm uppercase tracking-widest text-white/70">Your status</p>
                  <p className="mt-1 text-3xl font-bold capitalize">{profile.status}</p>
                  {step >= 0 && (
                    <ol className="mt-5 grid grid-cols-5 gap-2 text-xs">
                      {STEPS.map((name, index) => (
                        <li key={name} aria-current={index === step ? 'step' : undefined}>
                          <span className={`block h-2 rounded-full ${index <= step ? 'bg-white' : 'bg-white/25'}`} />
                          <span className="mt-1 hidden capitalize sm:block">{name}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="mt-4 text-sm text-white/80">
                    {profile.relationship === 'managed' ? 'Managed creator' : 'Independent creator'}
                    {profile.has_manager ? ' · A manager is assigned to you' : ''}
                  </p>
                </>
              ) : (
                <p>Complete your profile below to apply.</p>
              )}
              <p className="mt-4 text-sm text-white/80">Your account ID: {data.user_id}</p>
            </section>

            <form onSubmit={onSubmit} className={`${card} space-y-4 text-sm font-medium`}>
              <h2 className="text-2xl">Your profile</h2>
              <label className="block">
                Creator or channel name
                <input name="display_name" required minLength={2} maxLength={120} defaultValue={profile?.display_name} className={field} />
              </label>
              <label className="block">
                Contact email
                <input name="email" type="email" required maxLength={255} defaultValue={profile?.email} className={field} />
              </label>
              <label className="block">
                Channel link
                <input name="channel_url" type="url" required placeholder="https://" defaultValue={profile?.channel_url} className={field} />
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
                  Country (two letters)
                  <input name="country" maxLength={2} pattern="[A-Za-z]{2}" defaultValue={profile?.country ?? ''} className={field} />
                </label>
              </div>
              <label className="block">
                About your channel
                <textarea name="bio" rows={4} maxLength={1000} defaultValue={profile?.bio ?? ''} className={field} />
              </label>
              <label className="flex items-start gap-2 font-normal">
                <input name="listed_consent" type="checkbox" defaultChecked={profile?.listed_consent} className="mt-1" />
                <span>Brands may see my name, channel, niche and description. I can switch this off at any time.</span>
              </label>
              <button className="rounded-xl bg-slate-950 px-6 py-3 font-bold uppercase text-white hover:bg-primary">
                {profile ? 'Save profile' : 'Apply'}
              </button>
              <p role="status" className="font-normal text-slate-600">{message}</p>
            </form>

            {profile && (
              <>
                <Invitations />
                <YouTubeConnect />
                <Business />
                <DocumentUpload kinds={['identity', 'ownership']} />
                <Referrals />
                <Academy />
              </>
            )}

            <section className={card}>
              <h2 className="text-2xl">Coming to your dashboard</h2>
              <p className="mt-2 text-slate-600">
                Channel statistics. Need a hand? Open a{' '}
                <Link href="/help-desk" className="text-primary underline">support request</Link>, see our{' '}
                <Link href="/guides" className="text-primary underline">guides</Link>.
              </p>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
