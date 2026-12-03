'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { plural, short } from '@/lib/format';
import { useAuth } from './Auth';

interface Tracked {
  id: number;
  title: string;
  handle: string | null;
  checked_at: string | null;
  subs?: number | null;
  views_30d?: number;
  uploads_30d?: number;
  typical_views?: number;
}
interface Detail extends Tracked {
  content_map: {
    videos: number;
    formats: { shorts: number; long: number };
    days_between_uploads: number | null;
    topics: { term: string; videos: number; avg_views: number }[];
    series: { name: string; videos: number }[];
    best: { id: string; title: string; views: number }[];
  } | null;
}

const ago = (at: string | null) => {
  if (!at) return 'not checked yet';
  const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};

/** Channels a person follows: what they cover, how often they post, how they are growing. Public numbers only, never earnings. */
export function Competitors() {
  const { verified } = useAuth();
  const [list, setList] = useState<{ limit: number; items: Tracked[] } | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);

  const load = useCallback(async () => {
    try { setList(await authed('/api/account/tracked')); } catch (err) { setError(err instanceof Error ? err.message : 'Could not load your channels.'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try { await authed('/api/account/tracked', { method: 'POST', body: JSON.stringify({ input }) }); setInput(''); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not add that channel.'); }
    finally { setBusy(false); }
  }
  async function remove(c: Tracked) {
    setError('');
    try { await authed(`/api/account/tracked/${c.id}/remove`, { method: 'POST', body: '{}' }); if (detail?.id === c.id) setDetail(null); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); }
  }
  async function open(c: Tracked) {
    if (detail?.id === c.id) { setDetail(null); return; }
    try { setDetail(await authed<Detail>(`/api/account/tracked/${c.id}`)); } catch (err) { setError(err instanceof Error ? err.message : 'Could not open that channel.'); }
  }

  return (
    <section style={{ marginTop: 56 }} aria-labelledby="competitors-title">
      <h2 id="competitors-title" style={{ fontSize: 28, letterSpacing: '-0.03em' }}>Channels I follow</h2>
      <p style={{ marginTop: 8, color: 'var(--muted)' }}>Paste any public channel to see the topics it covers, how often it posts and how its views are moving. {list ? `${list.items.length} of ${list.limit} used.` : ''}</p>
      {verified && (
        <form className="toolbar" onSubmit={add}>
          <input className="input" aria-label="Channel link or handle" placeholder="Channel link or @handle" value={input} maxLength={200} onChange={(e) => setInput(e.target.value)} style={{ maxWidth: 420 }} />
          <button className="btn btn-primary" disabled={busy || input.trim().length < 3}>{busy ? 'Adding…' : 'Follow channel'}</button>
        </form>
      )}
      {error && <p role="alert" className="alert bad" style={{ marginTop: 16 }}>{error}</p>}
      {list && list.items.length === 0 && <p className="note" style={{ marginTop: 16 }}>You are not following any channel yet.</p>}
      {list && list.items.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 20 }}>
          <table>
            <thead><tr><th>Channel</th><th className="num">Subscribers</th><th className="num">Views a month</th><th className="num">Uploads (30 days)</th><th className="num">Typical views</th><th>Checked</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {list.items.map((c) => (
                <tr key={c.id}>
                  <td><button className="link" onClick={() => open(c)} style={{ background: 'none', border: 0, padding: 0, color: 'var(--brand-ink)', cursor: 'pointer', fontWeight: 600 }}>{c.title}</button></td>
                  <td className="num">{short(c.subs)}</td>
                  <td className="num">{c.checked_at ? short(c.views_30d) : '—'}</td>
                  <td className="num">{c.checked_at ? c.uploads_30d : '—'}</td>
                  <td className="num">{c.checked_at ? short(c.typical_views) : '—'}</td>
                  <td>{ago(c.checked_at)}</td>
                  <td><button className="btn btn-quiet" onClick={() => remove(c)} aria-label={`Stop following ${c.title}`}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detail && detail.content_map && (
        <div className="card" style={{ marginTop: 20 }}>
          <h3 style={{ marginTop: 0 }}>{detail.title}: what it covers</h3>
          <p className="note">From the titles and tags of its latest {detail.content_map.videos} videos: {detail.content_map.formats.long} long, {detail.content_map.formats.shorts} Shorts{detail.content_map.days_between_uploads !== null ? `, a video about every ${detail.content_map.days_between_uploads} days` : ''}. It shows what the channel talks about, not why it works.</p>
          {detail.content_map.topics.length > 0 ? (
            <div className="chips" style={{ marginTop: 14 }}>{detail.content_map.topics.map((t) => <span key={t.term} className="chip">{t.term}<small>{plural(t.videos, 'video')}</small></span>)}</div>
          ) : <p className="note" style={{ marginTop: 12 }}>No topic appears in two or more videos yet.</p>}
          {detail.content_map.series.length > 0 && <p style={{ marginTop: 14 }}><b>Series:</b> {detail.content_map.series.map((s) => `${s.name} (${s.videos})`).join(' · ')}</p>}
          <h4 style={{ margin: '18px 0 8px' }}>Its best recent videos</h4>
          <ul>{detail.content_map.best.map((b) => <li key={b.id}><a href={`https://www.youtube.com/watch?v=${encodeURIComponent(b.id)}`} target="_blank" rel="noopener noreferrer">{b.title}</a> <span className="note">{short(b.views)} views</span></li>)}</ul>
        </div>
      )}
    </section>
  );
}
