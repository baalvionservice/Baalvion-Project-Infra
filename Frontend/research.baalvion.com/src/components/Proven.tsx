'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { explore } from '@/lib/api';
import { COUNTRIES, languageFor } from '@/lib/countries';
import { short } from '@/lib/format';

interface Item { id: string; title: string; channel: string; subs: number; views: number; times_channel_size: number }
interface Found { region: string; q: string; days: number; items: Item[] }

const picture = (id: string) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;

async function look(q: string, region: string): Promise<Found> {
  const body = await (await fetch(`/api/research/proven?${new URLSearchParams({ q, region })}`)).json();
  if (!body.success) throw new Error(body.error?.message ?? 'Could not load these.');
  return body.data;
}

/**
 * Real thumbnails from videos that did far better than their channel's size. `suggest` fills in the topic from elsewhere on the page,
 * and `mine` is the visitor's own design, drawn on this device, to compare at the size viewers see.
 */
export function Proven({ suggest, mine }: { suggest: string; mine: string | null }) {
  const [topic, setTopic] = useState('');
  const [region, setRegion] = useState('US');
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');
  const latest = useRef(0);

  const show = useCallback(async (q: string, where: string, fresh: boolean) => {
    const turn = ++latest.current;
    setBusy(true); setError(''); setSearched(fresh);
    try {
      if (fresh) await explore(q, where, languageFor(where));
      const next = await look(q, where);
      if (turn === latest.current) setFound(next);
    } catch (err) { if (turn === latest.current) { setFound(null); setError(err instanceof Error ? err.message : 'That did not work.'); } }
    if (turn === latest.current) setBusy(false);
  }, []);

  useEffect(() => { if (suggest) { setTopic(suggest); show(suggest, region, false); } }, [suggest]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = topic.trim().length >= 2 && !busy;
  return (
    <section className="card" style={{ marginTop: 24 }} aria-labelledby="proven-h">
      <h2 id="proven-h" style={{ fontSize: 22, marginTop: 0 }}>Proven thumbnails</h2>
      <p style={{ marginTop: 6, color: 'var(--muted)', maxWidth: 720 }}>Only thumbnails from videos that got at least 3 times their channel&rsquo;s subscriber count in views, on channels under 100K subscribers.</p>
      <form className="form-grid" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); if (ready) show(topic.trim(), region, false); }}>
        <label>Topic, in a few words<input className="input" maxLength={80} value={topic} onChange={(e) => setTopic(e.target.value.replace(/[<>]/g, ''))} placeholder="budgeting" /></label>
        <label>Country<select className="input" value={region} onChange={(e) => setRegion(e.target.value)}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
        <button className="btn btn-primary" disabled={!ready}>{busy ? 'Looking…' : 'Show proven thumbnails'}</button>
      </form>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 14 }}>{error}</p>}
      {found && found.items.length === 0 && (
        <div style={{ marginTop: 18 }} role="status">
          <p>No proven video for &ldquo;{found.q}&rdquo; {searched ? 'in this search. Try a shorter or different topic.' : 'in our saved searches yet.'}</p>
          {!searched && <p style={{ marginTop: 10 }}><button className="btn" disabled={busy} onClick={() => show(found.q, found.region, true)}>Search YouTube for this topic</button></p>}
        </div>
      )}
      {found && found.items.length > 0 && (
        <div role="status">
          <ul className="proven-grid">
            {found.items.map((v) => (
              <li key={v.id}>
                <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`} target="_blank" rel="noopener noreferrer">
                  <img src={picture(v.id)} alt="" width={320} height={180} loading="lazy" />
                  <b>{v.title}</b>
                </a>
                <span className="note">{v.channel}</span>
                <span><span className="pill good">{v.times_channel_size}× channel size</span></span>
                <span className="note">{short(v.views)} views · {short(v.subs)} subscribers</span>
              </li>
            ))}
          </ul>
          {mine && (
            <>
              <h3 style={{ marginTop: 24 }}>Yours beside them, as small as a suggested video</h3>
              <div className="proven-row">
                {[found.items[0], null, ...found.items.slice(1, 3)].map((v) => (v === undefined ? null : (
                  <figure key={v ? v.id : 'mine'}>
                    <img src={v ? picture(v.id) : mine} alt={v ? v.title : 'Your design'} width={168} height={94} />
                    <figcaption className="note">{v ? v.channel : <b>Yours</b>}</figcaption>
                  </figure>
                )))}
              </div>
            </>
          )}
          <p className="note" style={{ marginTop: 16 }}>From YouTube searches in the last {found.days} days. No one outside a channel can see its click rate, and the title and topic count too, so this cannot promise clicks. Learn what these do and make your own: do not copy them. To measure yours, use &ldquo;Test &amp; compare&rdquo; in YouTube Studio.</p>
        </div>
      )}
    </section>
  );
}
