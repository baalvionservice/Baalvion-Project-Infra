'use client';

import { CURRENCIES } from '@/components/media/currencies';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Deliverables } from '@/components/media/Deliverables';
import { Messages } from '@/components/media/Messages';
import { TermsBanner } from '@/components/media/TermsBanner';
import { JoinTeam, Team } from './Team';
import { DocumentUpload } from '@/components/media/DocumentUpload';
import { action, apiMessage, card, field, words } from '@/components/media/dashboard';
import { DashboardShell, SignInPrompt, useTab } from '@/components/media/DashboardShell';
import { Report } from './Report';
import { CreatorFacts, type Creator } from './CreatorFacts';
import { platformName, short } from '@/lib/media/kit';
import { useAuth } from '@/contexts/AuthContext';
import { baalvion } from '@/lib/baalvion';

interface Brand { company_name: string; website: string; contact_name: string; email: string; country: string | null; status: string }
const PLATFORMS = ['youtube', 'instagram', 'tiktok', 'facebook', 'x', 'linkedin', 'twitch', 'telegram', 'sharechat'];
interface Brief {
  id: number; title: string; budget: string; currency: string; deadline: string; status: string; review_note: string | null;
  invites: { id: number; creator_name: string; fee: string; status: string }[];
}

const values = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, string>;

const LONG_FIELDS = [
  ['goals', 'Goals', 2000],
  ['deliverables', 'Deliverables', 2000],
  ['usage_rights', 'How you may use the content, and for how long', 1000],
  ['cancellation_terms', 'Cancellation terms', 1000],
] as const;

export default function BrandHubPage() {
  const { currentUser, loading } = useAuth();
  const [brand, setBrand] = useState<Brand | null | undefined>(undefined);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [message, setMessage] = useState('');
  const [find, setFind] = useState({ q: '', page: 1, platform: '', min_followers: '', country: '', sort: 'followers' });
  const [matches, setMatches] = useState(0);
  const [role, setRole] = useState<string | null>(null);
  const [saved, setSaved] = useState<Creator[]>([]);
  const verified = brand?.status === 'verified';
  const canWrite = role === 'owner' || role === 'manager';

  const load = useCallback(async () => {
    try {
      const me = (await baalvion.get('/media/brand/me')).data.data;
      const mine: Brand | null = me.brand;
      setBrand(mine);
      setRole(me.team_role);
      if (mine?.status === 'verified') setSaved((await baalvion.get('/media/brand/shortlist')).data.data);
      if (mine) setBriefs((await baalvion.get('/media/brand/briefs')).data.data);
    } catch (err) {
      setMessage(apiMessage(err));
    }
  }, []);

  useEffect(() => {
    if (!loading && currentUser) load();
  }, [loading, currentUser, load]);

  useEffect(() => {
    if (!verified) return;
    const timer = setTimeout(() => {
      baalvion.get('/media/brand/creators', { params: { ...find, limit: 24 } }).then(
        (res) => {
          setCreators(res.data.data);
          setMatches(Number(res.headers['x-total-count'] ?? res.data.data.length));
        },
        (err) => setMessage(apiMessage(err)),
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [verified, find]);

  async function send(event: FormEvent<HTMLFormElement>, request: (data: Record<string, string>) => Promise<unknown>, done: string, reset = false) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await request(values(form));
      if (reset) form.reset();
      await load();
      setMessage(done);
    } catch (err) {
      setMessage(apiMessage(err));
    }
  }

  const open = briefs.filter((b) => b.status === 'approved');
  const answered = briefs.flatMap((b) => b.invites).filter((i) => i.status === 'accepted').length;

  const [chosen, openTab] = useTab('home');
  const tabs = [
    ['home', 'Home'],
    ['campaigns', 'Campaigns'],
    ...(verified ? [['creators', 'Find creators']] : []),
    ['report', 'Report'],
    ['company', 'Company and team'],
  ].map(([key, label]) => ({ key, label }));
  // Until the company is saved there is only one thing to do.
  const tab = !brand ? 'company' : tabs.some((t) => t.key === chosen) ? chosen : 'home';

  return (
    <DashboardShell
      title={brand?.company_name ?? 'Brand dashboard'}
      intro={brand ? `Brand dashboard · ${words(brand.status)}` : brand === null ? 'Tell us about your company to start.' : undefined}
      tabs={brand ? tabs : undefined}
      tab={tab}
      onTab={openTab}
      message={message}
    >
      {!loading && !currentUser && <SignInPrompt to="/brand-hub" why="to see your dashboard." />}

      {brand !== undefined && (
        <>
          <TermsBanner />
          {brand && !verified && <p className="rounded-lg bg-amber-100 px-4 py-3 text-sm">We check each company before it can see creators or send briefs. Add a business document under Company and team to help.</p>}

          {brand && tab === 'home' && (
            <section className={card}>
              <h2 className="text-2xl">At a glance</h2>
              <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {([['Campaigns', briefs.length], ['Open to invitations', open.length], ['Invitations accepted', answered], ['Creators shortlisted', saved.length]] as const).map(([term, value]) => (
                  <div key={term}>
                    <dt className="text-sm text-slate-500">{term}</dt>
                    <dd className="text-4xl font-extrabold">{value}</dd>
                  </div>
                ))}
              </dl>
              {verified && (
                <div className="mt-6 flex flex-wrap gap-3">
                  {canWrite && <button type="button" className={action} onClick={() => openTab('campaigns')}>New campaign</button>}
                  <button type="button" className="rounded-full border border-slate-300 px-6 py-2.5 text-sm font-bold" onClick={() => openTab('creators')}>Find creators</button>
                </div>
              )}
            </section>
          )}

          {tab === 'campaigns' && (
            <>
            {verified && canWrite && (
              <form onSubmit={(e) => send(e, (data) => baalvion.post('/media/brand/briefs', data), 'Brief sent for review.', true)} className={`${card} space-y-4 text-sm font-medium`}>
                <h2 className="text-2xl">New campaign brief</h2>
                <label className="block">Title<input name="title" required minLength={5} maxLength={160} className={field} /></label>
                {LONG_FIELDS.map(([name, label, max]) => (
                  <label key={name} className="block">{label}<textarea name={name} required minLength={10} maxLength={max} rows={3} className={field} /></label>
                ))}
                <div className="grid gap-4 sm:grid-cols-3">
                  <label>Total budget<input name="budget" type="number" required min="1" step="0.01" className={field} /></label>
                  <label>Currency<select name="currency" className={field}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
                  <label>Deadline<input name="deadline" type="date" required min={new Date().toISOString().slice(0, 10)} className={field} /></label>
                </div>
                <button className={action}>Send for review</button>
              </form>
            )}

            {briefs.length > 0 && (
              <section className={card}>
                <h2 className="text-2xl">Your briefs</h2>
                <ul className="mt-3 divide-y">
                  {briefs.map((b) => (
                    <li key={b.id} className="py-3">
                      <p className="font-bold">{b.title}</p>
                      <p className="text-sm text-slate-600">{b.currency} {b.budget} · by {b.deadline} · {words(b.status)}</p>
                      {b.review_note && <p className="text-sm text-amber-700">Reviewer: {b.review_note}</p>}
                      {b.invites.map((i) => (
                        <div key={i.id} className="text-sm">
                          <p>{i.creator_name}: {b.currency} {i.fee}, {words(i.status).toLowerCase()}</p>
                          {i.status === 'accepted' && <Deliverables inviteId={i.id} as="brand" />}
                          {i.status !== 'declined' && <Messages inviteId={i.id} as="brand" />}
                        </div>
                      ))}
                    </li>
                  ))}
                </ul>
              </section>
            )}
              {briefs.length === 0 && <p className="text-slate-600">{verified ? 'No campaigns yet.' : 'You can send campaigns once your company is verified.'}</p>}
            </>
          )}

          {tab === 'creators' && (
            <>
            {verified && saved.length > 0 && (
              <section className={card}>
                <h2 className="text-2xl">Shortlist</h2>
                <ul className="mt-2 divide-y text-sm">
                  {saved.map((c) => (
                    <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2">
                      <span><b>{c.display_name}</b> {[c.niche, c.country, c.total_followers ? `${short(c.total_followers)} followers` : ''].filter(Boolean).join(' · ')}</span>
                      {canWrite && <button type="button" className="underline" onClick={() => baalvion.delete(`/media/brand/shortlist/${c.id}`).then(load, (err) => setMessage(apiMessage(err)))}>Remove</button>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {verified && (
              <section className={card}>
                <h2 className="text-2xl">Creators</h2>
                <p className="mt-1 text-sm text-slate-500">Only creators our team approved and who agreed to be listed. Each shows whether we have checked their figures.</p>
                <input type="search" value={find.q} onChange={(e) => setFind({ ...find, q: e.target.value, page: 1 })} placeholder="Search name, niche or description" aria-label="Search creators" className={field} />
                <div className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
                  <label>Platform<select value={find.platform} onChange={(e) => setFind({ ...find, platform: e.target.value, page: 1 })} className={field}><option value="">Any</option>{PLATFORMS.map((p) => <option key={p} value={p}>{platformName(p)}</option>)}</select></label>
                  <label>Followers at least<select value={find.min_followers} onChange={(e) => setFind({ ...find, min_followers: e.target.value, page: 1 })} className={field}>{[['', 'Any'], ['1000', '1K'], ['10000', '10K'], ['100000', '100K'], ['1000000', '1M']].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
                  <label>Creator country<input value={find.country} onChange={(e) => setFind({ ...find, country: e.target.value, page: 1 })} maxLength={2} placeholder="IN" className={field} /></label>
                  <label>Order<select value={find.sort} onChange={(e) => setFind({ ...find, sort: e.target.value, page: 1 })} className={field}><option value="followers">Most followers</option><option value="name">Name</option></select></label>
                </div>
                {creators.length === 0 && <p className="mt-3 text-slate-600">No creators match.</p>}
                {matches > 24 && (
                  <p className="mt-3 flex items-center gap-3 text-sm">
                    <button type="button" disabled={find.page <= 1} onClick={() => setFind({ ...find, page: find.page - 1 })} className="font-semibold underline disabled:opacity-40">Previous</button>
                    Page {find.page} of {Math.ceil(matches / 24)} · {matches} creators
                    <button type="button" disabled={find.page * 24 >= matches} onClick={() => setFind({ ...find, page: find.page + 1 })} className="font-semibold underline disabled:opacity-40">Next</button>
                  </p>
                )}
                <ul className="mt-3 divide-y">
                  {creators.map((c) => (
                    <li key={c.id} className="py-4">
                      <p className="font-bold">{c.display_name}</p>
                      <p className="text-sm text-slate-600">{[c.niche, c.country].filter(Boolean).join(' · ')}</p>
                      <p className="text-sm">{c.bio}</p>
                      <CreatorFacts creator={c} />
                      {canWrite && (saved.some((x) => x.id === c.id)
                        ? <p className="text-sm text-emerald-700">On your shortlist</p>
                        : <button type="button" className="block text-sm font-semibold underline" onClick={() => baalvion.put(`/media/brand/shortlist/${c.id}`).then(load, (err) => setMessage(apiMessage(err)))}>Save to shortlist</button>)}
                      {canWrite && open.length > 0 && (
                        <form
                          onSubmit={(e) => send(e, (data) => baalvion.post(`/media/brand/briefs/${data.brief}/invites`, { creator_id: c.id, fee: data.fee }), `Invitation sent to ${c.display_name}.`, true)}
                          className="mt-2 flex flex-wrap items-end gap-2 text-sm"
                        >
                          <select name="brief" aria-label="Brief" className="rounded-lg border px-2 py-2">
                            {open.map((b) => <option key={b.id} value={b.id}>{b.title} ({b.currency})</option>)}
                          </select>
                          <input name="fee" type="number" required min="1" step="0.01" aria-label="Fee" placeholder="Fee" className="w-32 rounded-lg border px-2 py-2" />
                          <button className="rounded-lg bg-slate-950 px-4 py-2 font-bold text-white">Invite</button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            </>
          )}

          {brand && tab === 'report' && <Report />}

          {tab === 'company' && (
            <>
              {!brand && <JoinTeam onJoined={load} />}
            {(!brand || role === 'owner') && (
            <form onSubmit={(e) => send(e, (data) => baalvion.put('/media/brand/me', data), 'Company saved.')} className={`${card} grid gap-4 text-sm font-medium sm:grid-cols-2`}>
              <h2 className="text-2xl sm:col-span-2">Company</h2>
              <label>Company name<input name="company_name" required minLength={2} maxLength={160} defaultValue={brand?.company_name} className={field} /></label>
              <label>Website<input name="website" type="url" required placeholder="https://" defaultValue={brand?.website} className={field} /></label>
              <label>Your name<input name="contact_name" required minLength={2} maxLength={120} defaultValue={brand?.contact_name} className={field} /></label>
              <label>Work email<input name="email" type="email" required defaultValue={brand?.email} className={field} /></label>
              <label>Country (two letters)<input name="country" maxLength={2} pattern="[A-Za-z]{2}" defaultValue={brand?.country ?? ''} className={field} /></label>
              <div className="self-end"><button className={action}>Save company</button></div>
              <p className="font-normal text-slate-500 sm:col-span-2">Changing the name or website sends the company for checking again.</p>
            </form>
            )}
              {role === 'owner' && <Team />}
              {role === 'owner' && <DocumentUpload kinds={['business']} />}
              {brand && role !== 'owner' && <p className="text-slate-600">Only the account owner can change company details and the team.</p>}
            </>
          )}
        </>
      )}
    </DashboardShell>
  );
}
