'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { PLATFORM_NAMES, type AccessAnswer, type SocialProfile } from '@/lib/access';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';

interface Row { platform: string; url: string; followers: string; avg_views: string }
const emptyRow = (platform = 'youtube'): Row => ({ platform, url: '', followers: '', avg_views: '' });
const toRow = (s: SocialProfile): Row => ({ platform: s.platform, url: s.url, followers: String(s.followers), avg_views: s.avg_views == null ? '' : String(s.avg_views) });
const whole = (v: string) => (/^\d{1,10}$/.test(v.replace(/[,\s]/g, '')) ? Number(v.replace(/[,\s]/g, '')) : null);
const number = (n: number) => n.toLocaleString('en-US');
const sourceText = (s: SocialProfile) => (s.owner_proved ? 'checked with YouTube, ownership confirmed' : s.source === 'youtube' ? 'checked with YouTube' : 'your own figure');

export function AccessApplication() {
  const router = useRouter();
  const { status, verified, signOut } = useAuth();
  const [data, setData] = useState<AccessAnswer | null>(null);
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [form, setForm] = useState({ name: '', country: '', niche: '', about: '', consent: false });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [connect, setConnect] = useState(false);

  const fill = useCallback((d: AccessAnswer) => {
    setData(d);
    const a = d.application;
    if (!a) return;
    setForm({ name: a.name ?? '', country: a.country ?? '', niche: a.niche ?? '', about: a.about ?? '', consent: false });
    if (a.socials.length) setRows(a.socials.map(toRow));
  }, []);
  const load = useCallback(() => {
    setError('');
    authed<AccessAnswer>('/api/account/access').then(fill, (e) => setError(e instanceof Error ? e.message : 'Could not load this page.'));
    authed<{ enabled: boolean }>('/api/account/channels').then((c) => setConnect(c.enabled), () => setConnect(false));
  }, [fill]);

  useEffect(() => { if (status === 'out') router.replace('/login?next=%2Fwaitlist'); }, [status, router]);
  // With the waiting list off there is nothing to apply for, so this address goes straight to the dashboard.
  useEffect(() => { if (data?.state === 'open') router.replace('/dashboard'); }, [data?.state, router]);
  useEffect(() => { if (status === 'in') load(); }, [status, load]);

  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const socials = [];
    for (const r of rows) {
      const followers = whole(r.followers);
      if (!r.url.trim()) return setError(`Add the link to your ${PLATFORM_NAMES[r.platform] ?? r.platform} profile, or remove that row.`);
      if (followers === null) return setError(`Enter your follower count for ${PLATFORM_NAMES[r.platform] ?? r.platform} as a number.`);
      const url = r.url.trim();
      socials.push({ platform: r.platform, url: /^https?:\/\//i.test(url) ? url : `https://${url}`, followers, avg_views: r.avg_views.trim() ? whole(r.avg_views) : null });
    }
    if (!form.consent) return setError('Please tick the box so we may review these details.');
    setBusy(true);
    try {
      fill(await authed<AccessAnswer>('/api/account/access', { method: 'POST', body: JSON.stringify({ ...form, consent: true, socials }) }));
      setEditing(false);
      window.scrollTo({ top: 0 });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not send your application.'); } finally { setBusy(false); }
  }

  async function connectYouTube() {
    setError('');
    try { window.location.href = (await authed<{ url: string }>('/api/account/channels/connect', { method: 'POST', body: '{}' })).url; }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not start the connection.'); }
  }
  async function download() {
    try {
      const blob = new Blob([JSON.stringify(await authed('/api/account/export'), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: 'baalvion-research-my-data.json' }).click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not prepare the download.'); }
  }
  async function remove() {
    if (!window.confirm('Delete your application and everything saved on this site?')) return;
    try { await authed('/api/account/erase', { method: 'POST', body: '{}' }); setRows([emptyRow()]); setForm({ name: '', country: '', niche: '', about: '', consent: false }); load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not delete it.'); }
  }

  if (status !== 'in' || (!data && !error)) return <div className="wrap section"><p className="note">Loading…</p></div>;
  const a = data?.application ?? null;
  const open = data?.state === 'open' || data?.state === 'approved';
  const showForm = data && (!a || data.state === 'declined' || editing);

  return (
    <div className="wrap section" style={{ maxWidth: 760, paddingInline: 24 }}>
      <h1>{open ? 'Your account is open' : data?.state === 'waiting' ? 'You are on the waiting list' : data?.state === 'declined' ? 'We could not approve this yet' : 'Apply for access'}</h1>
      {open && <p className="sub" style={{ marginTop: 12 }}><Link href="/dashboard" className="btn btn-primary">Go to your dashboard</Link></p>}
      {data?.state === 'none' && <p style={{ marginTop: 12 }}>New accounts are opened one at a time. Tell us where your audience is and our team will review it.</p>}
      {data?.state === 'waiting' && <p style={{ marginTop: 12 }}>Thank you. Our team is reviewing your profiles. Come back and sign in to see the result.</p>}
      {data?.state === 'declined' && <p role="status" style={{ marginTop: 12 }}><b>From our team:</b> {a?.note_from_us}</p>}
      <VerifyNotice />

      {a && !showForm && (
        <div className="card" style={{ marginTop: 22 }}>
          <h3 style={{ marginTop: 0 }}>{a.name}: {number(a.total_followers)} followers in total</h3>
          <ul style={{ marginTop: 14, display: 'grid', gap: 10 }}>
            {a.socials.map((s) => (
              <li key={s.url}><b>{PLATFORM_NAMES[s.platform] ?? s.platform}</b> · {number(s.followers)} followers <span className="note">({sourceText(s)})</span><br /><a href={s.url} rel="noopener noreferrer nofollow" target="_blank" style={{ overflowWrap: 'anywhere' }}>{s.url}</a></li>
            ))}
          </ul>
          <p style={{ marginTop: 18 }}><button className="btn" onClick={() => setEditing(true)}>Change my details</button></p>
        </div>
      )}

      {showForm && (
        <form className="card" style={{ marginTop: 22 }} onSubmit={submit} noValidate>
          <div className="form-grid" style={{ marginTop: 0 }}>
            <label>Your name or creator name<input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} required /></label>
            <label>Country (2 letters, for example IN)<input className="input" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} maxLength={2} /></label>
            <label>What you make videos or posts about<input className="input" value={form.niche} onChange={(e) => setForm({ ...form, niche: e.target.value })} maxLength={60} /></label>
            <label>Anything else we should know<textarea className="input" rows={3} value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })} maxLength={1000} /></label>
          </div>
          <h3 style={{ marginTop: 26 }}>Your social profiles</h3>
          <p className="note">Add every platform where you have an audience. We read YouTube subscriber counts from YouTube. Other figures are shown to our team as your own.</p>
          {rows.map((r, i) => (
            <fieldset key={i} className="form-grid" style={{ marginTop: 16, border: 0, padding: 0, gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
              <legend className="sr">Profile {i + 1}</legend>
              <label>Platform<select className="input" value={r.platform} onChange={(e) => set(i, { platform: e.target.value })}>{data.platforms.map((p) => <option key={p} value={p}>{PLATFORM_NAMES[p] ?? p}</option>)}</select></label>
              <label>Profile link<input className="input" value={r.url} onChange={(e) => set(i, { url: e.target.value })} placeholder={r.platform === 'youtube' ? 'youtube.com/@yourname' : 'https://…'} maxLength={300} /></label>
              <label>Followers<input className="input" inputMode="numeric" value={r.followers} onChange={(e) => set(i, { followers: e.target.value })} maxLength={13} /></label>
              <label>Typical views per post (optional)<input className="input" inputMode="numeric" value={r.avg_views} onChange={(e) => set(i, { avg_views: e.target.value })} maxLength={13} /></label>
              {rows.length > 1 && <button type="button" className="btn btn-sm" style={{ justifySelf: 'start', alignSelf: 'end' }} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>}
            </fieldset>
          ))}
          {rows.length < 15 && <p style={{ marginTop: 16 }}><button type="button" className="btn" onClick={() => setRows([...rows, emptyRow('instagram')])}>Add another platform</button></p>}
          <label className="check" style={{ display: 'flex', gap: 10, marginTop: 20 }}>
            <input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
            <span>Baalvion may review these details and open the links to decide on my access. See the <Link href="/privacy">privacy policy</Link>.</span>
          </label>
          <p style={{ marginTop: 20, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-lg" disabled={busy || !verified}>{busy ? 'Sending…' : a ? 'Send again' : 'Send application'}</button>
            {editing && <button type="button" className="btn btn-lg" onClick={() => { setEditing(false); if (data) fill(data); }}>Cancel</button>}
          </p>
        </form>
      )}

      {error && <p role="alert" style={{ color: 'var(--bad)', marginTop: 16 }}>{error}</p>}
      {!open && data && (
        <div style={{ marginTop: 26, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {connect && <button className="btn" onClick={connectYouTube} disabled={!verified}>Confirm my YouTube channel with Google</button>}
          <button className="btn btn-quiet" onClick={() => load()}>Check again</button>
          <button className="btn btn-quiet" onClick={download}>Download my data</button>
          {a && <button className="btn btn-quiet" onClick={remove}>Delete my application</button>}
          <button className="btn btn-quiet" onClick={signOut}>Log out</button>
        </div>
      )}
    </div>
  );
}
