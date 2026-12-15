'use client';

import { ProLock } from './ProLock';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { COUNTRIES, languageFor } from '@/lib/countries';
import { useAuth } from './Auth';
import { CopyButton } from './CopyButton';
import { VerifyNotice } from './VerifyNotice';

interface Usage { enabled: boolean; locked?: boolean; monthly_credits: number; used: number; remaining: number }
interface Channel { id: number; title: string }
interface Titles { titles: string[]; description: string; tags: string[]; credits_charged: number; credits_remaining: number; based_on: string }
interface Idea { title: string; concept: string; angle: string; audience: string; format: string; keywords: string[]; hashtags: string[]; why: string }
interface Ideas { q: string; mode: string; ideas: Idea[]; credits_charged: number; credits_remaining: number; based_on: string }
interface Audit { based_on: string; channel: string; enough: boolean; findings: { level: 'good' | 'watch' | 'info'; title: string; detail: string }[] }

const TONE = { good: 'good', watch: 'warn', info: '' } as const;

export function AiTools() {
  const router = useRouter();
  const { status, verified } = useAuth();
  const [usage, setUsage] = useState<Usage | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [titles, setTitles] = useState<Titles | null>(null);
  const [coach, setCoach] = useState<{ answer: string; based_on: string } | null>(null);
  const [audit, setAudit] = useState<Audit | null>(null);
  const [channelId, setChannelId] = useState('');
  const [ideas, setIdeas] = useState<Ideas | null>(null);
  const [start, setStart] = useState({ q: '', country: 'US', mode: 'any' });
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setStart({ q: (p.get('q') ?? '').replace(/[<>]/g, '').slice(0, 80), country: /^[A-Z]{2}$/.test(p.get('country') ?? '') ? String(p.get('country')) : 'US', mode: ['long', 'shorts'].includes(p.get('mode') ?? '') ? String(p.get('mode')) : 'any' });
  }, []);

  const load = async () => {
    try {
      setUsage(await authed('/api/account/ai/usage'));
      setChannels((await authed<{ items: Channel[] }>('/api/account/channels')).items);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load.'); }
  };
  useEffect(() => {
    if (status === 'out') router.replace('/login?next=%2Fai');
    if (status === 'in') load();
  }, [status, router]);

  async function run(name: string, work: () => Promise<void>) {
    setBusy(name); setError('');
    try { await work(); await load(); } catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); } finally { setBusy(''); }
  }
  const writeTitles = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const region = String(f.get('region'));
    return run('titles', async () => setTitles(await authed<Titles>('/api/account/ai/titles', { method: 'POST', body: JSON.stringify({ q: String(f.get('q')), region, language: languageFor(region), draft: String(f.get('draft') || '') || undefined }) })));
  };
  const planIdeas = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const region = String(f.get('region'));
    return run('ideas', async () => setIdeas(await authed<Ideas>('/api/account/ai/ideas', { method: 'POST', body: JSON.stringify({ q: String(f.get('q')), region, language: languageFor(region), mode: String(f.get('mode')) }) })));
  };
  const askCoach = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    return run('coach', async () => setCoach(await authed('/api/account/ai/coach', { method: 'POST', body: JSON.stringify({ question: String(f.get('question')), ...(channelId ? { channel_id: Number(channelId) } : {}) }) })));
  };
  const runAudit = () => run('audit', async () => setAudit(await authed<Audit>(`/api/account/channels/${channelId}/audit`)));

  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  const off = usage && !usage.enabled;
  return (
    <div className="wrap page-top bv-two" style={{ paddingBottom: 96, minHeight: '65vh' }}>
      <span className="kicker">AI help</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>Titles, coaching and your channel audit</h1>
      <p style={{ marginTop: 12, color: 'var(--muted)', maxWidth: 720 }}>
        The AI only uses real data shown to it (a real search result, or your own channel numbers) and is told never to invent figures or promise results. Treat its output as ideas.
        {usage && usage.enabled && !usage.locked ? ` You have used ${usage.used} of ${usage.monthly_credits} AI credits this month.` : ''}
      </p>
      <VerifyNotice />
      {usage?.locked && <ProLock what="AI help" />}
      {off && !usage?.locked && <p className="alert warn" style={{ marginTop: 18 }}>The AI features are not switched on yet. The channel audit works without AI.</p>}
      {error && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>}

      <section className="card" style={{ marginTop: 28 }}>
        <h2 style={{ fontSize: 22, marginTop: 0 }}>Title, description and tags</h2>
        <form className="form-grid" onSubmit={writeTitles} style={{ marginTop: 14 }}>
          <label>Keyword<input className="input" name="q" required minLength={2} maxLength={80} placeholder="stop overspending" /></label>
          <label>Country<select className="input" name="region" defaultValue="US">{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
          <label>Your draft title (optional)<input className="input" name="draft" maxLength={120} /></label>
          <button className="btn btn-primary" disabled={!verified || off || busy === 'titles'}>{busy === 'titles' ? 'Writing…' : 'Write options'}</button>
        </form>
        {titles && (
          <div style={{ marginTop: 20 }}>
            <h3>Title options</h3>
            <ul>{titles.titles.map((t) => <li key={t} style={{ margin: '6px 0' }}>{t}</li>)}</ul>
            <h3 style={{ marginTop: 16 }}>Description</h3>
            <p style={{ whiteSpace: 'pre-wrap' }}>{titles.description}</p>
            <p className="chips" style={{ marginTop: 12 }}>{titles.tags.map((t) => <span key={t} className="chip">{t}</span>)}</p>
            <p style={{ marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}><CopyButton text={titles.description} label="Copy description" /><CopyButton text={titles.tags.join(', ')} label="Copy tags" /></p>
            <p className="note" style={{ marginTop: 10 }}>{titles.based_on} {titles.credits_charged} credits used.</p>
          </div>
        )}
      </section>

      <section className="card" id="ideas" style={{ marginTop: 24 }}>
        <h2 style={{ fontSize: 22, marginTop: 0 }}>20 video ideas</h2>
        <p className="note">Twenty ideas from a real search for your keyword: a title, the concept, who it is for, the format, keywords and hashtags, and why viewers may care. Starting points only; nothing here promises views.</p>
        <form className="form-grid" onSubmit={planIdeas} style={{ marginTop: 14 }} key={start.q + start.country + start.mode}>
          <label>Keyword<input className="input" name="q" required minLength={2} maxLength={80} defaultValue={start.q} placeholder="stop overspending" /></label>
          <label>Country<select className="input" name="region" defaultValue={start.country}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
          <label>Kind of video<select className="input" name="mode" defaultValue={start.mode}><option value="any">Long videos and Shorts</option><option value="long">Long videos only</option><option value="shorts">Shorts only</option></select></label>
          <button className="btn btn-primary" disabled={!verified || off || busy === 'ideas'}>{busy === 'ideas' ? 'Planning…' : 'Plan 20 ideas'}</button>
        </form>
        {ideas && (
          <div style={{ marginTop: 20 }}>
            <ol className="idea-list">
              {ideas.ideas.map((i) => (
                <li key={i.title} className="tile">
                  <b style={{ fontSize: 17 }}>{i.title}</b>
                  <p style={{ marginTop: 6 }}>{i.concept}</p>
                  <p className="note" style={{ marginTop: 6 }}><b>Angle:</b> {i.angle} · <b>For:</b> {i.audience} · <b>Format:</b> {i.format}</p>
                  <p className="note" style={{ marginTop: 4 }}><b>Why it may work:</b> {i.why}</p>
                  <p className="chips" style={{ marginTop: 8 }}>{[...i.keywords, ...i.hashtags].map((k) => <span key={k} className="chip">{k}</span>)}</p>
                  <p style={{ marginTop: 8 }}><CopyButton text={`${i.title}\n${i.concept}\n${i.hashtags.join(' ')}`} label="Copy idea" /></p>
                </li>
              ))}
            </ol>
            <p style={{ marginTop: 14 }}><CopyButton text={ideas.ideas.map((i, n) => `${n + 1}. ${i.title}`).join('\n')} label="Copy all 20 titles" /></p>
            <p className="note" style={{ marginTop: 10 }}>{ideas.based_on} {ideas.credits_charged} credits used.</p>
          </div>
        )}
      </section>

      <section className="card" style={{ marginTop: 24 }}>
        <h2 style={{ fontSize: 22, marginTop: 0 }}>Channel audit</h2>
        <p className="note">Rules applied to your own YouTube Analytics numbers. No AI and no credits. Connect a channel first on <a href="/channels">My channels</a>.</p>
        {channels.length === 0 ? <p style={{ marginTop: 12 }}>No channel connected yet.</p> : (
          <p style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <select className="input" aria-label="Channel" value={channelId} onChange={(e) => setChannelId(e.target.value)} style={{ maxWidth: 320 }}>
              <option value="">Choose a channel</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <button className="btn" disabled={!channelId || busy === 'audit'} onClick={runAudit}>Run the audit</button>
          </p>
        )}
        {audit && (
          <div style={{ marginTop: 18, display: 'grid', gap: 12 }}>
            {audit.findings.map((f) => (
              <div key={f.title} className="tile"><span className={`pill ${TONE[f.level]}`}>{f.level === 'good' ? 'Good' : f.level === 'watch' ? 'Watch' : 'Note'}</span><b style={{ fontSize: 17, display: 'block', marginTop: 8 }}>{f.title}</b><p style={{ marginTop: 4, color: 'var(--muted)', fontSize: 15 }}>{f.detail}</p></div>
            ))}
          </div>
        )}
      </section>

      <section className="card" style={{ marginTop: 24 }}>
        <h2 style={{ fontSize: 22, marginTop: 0 }}>Creator coach</h2>
        <p className="note">Ask about your channel. The coach sees your last 28 days (if a channel is chosen above) and your saved keywords, and says what data is missing instead of guessing.</p>
        <form className="form-grid" onSubmit={askCoach} style={{ marginTop: 14 }}>
          <label>Your question<textarea className="input" name="question" required minLength={5} maxLength={500} rows={3} /></label>
          <button className="btn btn-primary" disabled={!verified || off || busy === 'coach'}>{busy === 'coach' ? 'Thinking…' : 'Ask the coach'}</button>
        </form>
        {coach && <div style={{ marginTop: 18 }}><p style={{ whiteSpace: 'pre-wrap' }}>{coach.answer}</p><p className="note" style={{ marginTop: 10 }}>{coach.based_on}</p></div>}
      </section>
    </div>
  );
}
