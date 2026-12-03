'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import { countryByCode } from '@/lib/countries';
import { short } from '@/lib/format';
import { useAuth } from './Auth';
import { Icon } from './Icon';
import { VerifyNotice } from './VerifyNotice';
import { Competitors } from './Competitors';

export interface Saved {
  id: number;
  q: string;
  region: string;
  language: string;
  checked_at: string | null;
  score: number | null;
  small_wins: number | null;
  median_views: number | null;
  change: number | null;
}
interface List { limit: number; items: Saved[] }
interface Point { at: string; score: number; small_wins: number; median_views: number }

/** The score of one saved keyword over time, from its own checks. With one check there is nothing to compare yet. */
function TrendPanel({ id, q, close }: { id: number; q: string; close: () => void }) {
  const [points, setPoints] = useState<Point[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    authed<{ history: Point[] }>(`/api/account/saved/${id}`).then((d) => setPoints(d.history), () => setError('Could not load the history.'));
  }, [id]);
  const w = 560; const h = 120; const pad = 8;
  const line = points && points.length > 1
    ? points.map((p, i) => `${pad + (i / (points.length - 1)) * (w - 2 * pad)},${h - pad - (p.score / 100) * (h - 2 * pad)}`).join(' ')
    : '';
  return (
    <section className="card" style={{ marginTop: 20 }}>
      <h3 style={{ marginTop: 0 }}>{q}: opportunity over time <button className="btn btn-quiet" onClick={close}>Close</button></h3>
      {error && <p role="alert" className="note">{error}</p>}
      {!points && !error && <div className="skeleton" style={{ height: 80 }} />}
      {points && points.length < 2 && <p className="note">Only one check so far. Re-check on another day to see whether the opening is growing or closing.</p>}
      {points && points.length > 1 && (
        <>
          <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Opportunity score from ${points[0].score} to ${points[points.length - 1].score} over ${points.length} checks`} style={{ width: '100%', maxWidth: w }}>
            <polyline points={line} fill="none" stroke="var(--brand)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <p className="note">{points.length} checks, {new Date(points[0].at).toLocaleDateString()} to {new Date(points[points.length - 1].at).toLocaleDateString()}. Score {points[0].score} to {points[points.length - 1].score}.</p>
        </>
      )}
    </section>
  );
}

const ago = (at: string | null) => {
  if (!at) return 'not checked yet';
  const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};

export function SaveButton({ q, region, language }: { q: string; region: string; language: string }) {
  const { status, verified } = useAuth();
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle');
  const [error, setError] = useState('');
  if (status === 'loading') return null;
  if (status === 'out') {
    const next = typeof window === 'undefined' ? '/account' : window.location.pathname + window.location.search;
    return <Link href={`/signup?next=${encodeURIComponent(next)}`} className="btn">Sign up free to save</Link>;
  }
  if (!verified) return <span className="note">Verify your email to save keywords. <Link href="/account">How</Link></span>;
  async function save() {
    setState('busy'); setError('');
    try { await authed('/api/account/saved', { method: 'POST', body: JSON.stringify({ q, region, language }) }); setState('saved'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save'); setState('idle'); }
  }
  return (
    <span style={{ display: 'inline-flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      {state === 'saved'
        ? <><span className="ok"><Icon name="check" size={18} />Saved</span><Link href="/account" className="btn btn-quiet">View my keywords</Link></>
        : <button className="btn" onClick={save} disabled={state === 'busy'}>{state === 'busy' ? 'Saving…' : 'Save this keyword'}</button>}
      {error && <span role="alert" className="note" style={{ color: 'var(--bad)' }}>{error}</span>}
    </span>
  );
}

export function Account() {
  const router = useRouter();
  const { status, email, signOut } = useAuth();
  const [list, setList] = useState<List | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<number | 'all' | null>(null);
  const [trend, setTrend] = useState<Saved | null>(null);

  const load = useCallback(async () => {
    try { setList(await authed<List>('/api/account/saved')); setError(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load your keywords.'); }
  }, []);

  useEffect(() => {
    if (status === 'out') router.replace('/login?next=%2Faccount');
    if (status === 'in') {
      // The browser extension sends people here with ?save=keyword to add it to their list.
      const p = new URLSearchParams(window.location.search);
      const q = p.get('save');
      if (q) {
        window.history.replaceState(null, '', '/account');
        authed('/api/account/saved', { method: 'POST', body: JSON.stringify({ q, region: p.get('country') ?? 'US', language: p.get('lang') ?? 'en' }) })
          .catch((err) => setError(err instanceof Error ? err.message : 'Could not save that keyword.')).finally(load);
      } else load();
    }
  }, [status, router, load]);

  async function act(id: number, work: () => Promise<unknown>) {
    setBusy(id); setError('');
    try { await work(); await load(); } catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); } finally { setBusy(null); }
  }
  const recheck = (s: Saved) => act(s.id, () => authed(`/api/account/saved/${s.id}/check`, { method: 'POST', body: '{}' }));
  const remove = (s: Saved) => act(s.id, () => authed(`/api/account/saved/${s.id}/remove`, { method: 'POST', body: '{}' }));
  async function download() {
    setError('');
    try {
      const data = await authed('/api/account/export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = 'baalvion-research-my-data.json'; a.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not prepare your data.'); }
  }
  async function eraseAll() {
    if (!window.confirm('Delete all your research data? This removes saved keywords and history, followed and connected channels (and their numbers), AI usage, reports, workspaces, business records, linked browsers, set-up answers and share links. It does not close your sign-in account or remove payment records we must keep by law. This cannot be undone.')) return;
    setBusy('all'); setError('');
    try { await authed('/api/account/erase', { method: 'POST', body: '{}' }); await load(); } catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); } finally { setBusy(null); }
  }

  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;

  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh' }}>
      <span className="kicker">Your account</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>My keywords</h1>
      <p style={{ marginTop: 12, color: 'var(--muted)' }}>Signed in as {email ?? 'your account'}. {list ? `${list.items.length} of ${list.limit} saved.` : ''}</p>
      <p style={{ marginTop: 18 }}><Link href="/explore" className="btn btn-primary">Explore a new keyword</Link></p>

      <VerifyNotice />
      {error && <p role="alert" className="alert bad" style={{ marginTop: 20 }}>{error}</p>}

      {list && list.items.length === 0 && (
        <div className="card" style={{ marginTop: 32, textAlign: 'center', padding: 48 }}>
          <h2 style={{ fontSize: 24 }}>No saved keywords yet</h2>
          <p style={{ marginTop: 10 }}>Search a keyword and press “Save this keyword”. Re-check it later to see whether the opening is growing or closing.</p>
        </div>
      )}

      {list && list.items.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 28 }}>
          <table>
            <thead><tr><th>Keyword</th><th>Country</th><th className="num">Opportunity</th><th className="num">Change</th><th className="num">Typical views</th><th>Last checked</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {list.items.map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/explore?${new URLSearchParams({ q: s.q, country: s.region, lang: s.language })}`}>{s.q}</Link></td>
                  <td>{countryByCode(s.region)?.name ?? s.region}</td>
                  <td className="num">{s.score === null ? '—' : `${s.score}/100`}</td>
                  <td className="num" style={{ color: s.change === null || s.change === 0 ? 'var(--muted)' : s.change > 0 ? 'var(--good)' : 'var(--bad)' }}>
                    {s.change === null ? '—' : s.change === 0 ? 'no change' : `${s.change > 0 ? '▲' : '▼'} ${Math.abs(s.change)}`}
                  </td>
                  <td className="num">{short(s.median_views)}</td>
                  <td>{ago(s.checked_at)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn" disabled={busy === s.id} onClick={() => recheck(s)}>{busy === s.id ? 'Checking…' : s.score === null ? 'Check' : 'Re-check'}</button>{' '}
                    <button className="btn btn-quiet" onClick={() => setTrend(trend?.id === s.id ? null : s)}>Trend</button>{' '}
                    <button className="btn btn-quiet" disabled={busy === s.id} onClick={() => remove(s)} aria-label={`Remove ${s.q}`}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Competitors />

      {trend && <TrendPanel key={trend.id} id={trend.id} q={trend.q} close={() => setTrend(null)} />}

      <div style={{ marginTop: 64, paddingTop: 24, borderTop: '1px solid var(--line)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button className="btn" onClick={signOut}>Log out</button>
        <button className="btn" onClick={download}>Download my data</button>{' '}
        <button className="btn" onClick={eraseAll} disabled={busy === 'all'}>Delete all my research data</button>
      </div>
      <p className="note" style={{ marginTop: 14 }}>A check can use a little of the daily YouTube allowance when nobody has searched that keyword recently.</p>
    </div>
  );
}
