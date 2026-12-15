'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { authed } from '@/lib/auth';
import type { Exploration } from '@/lib/api';
import { gapPhrases, windowView } from '@/lib/timing';
import { useViewerClock } from '@/lib/useNow';
import { plural } from '@/lib/format';
import { useAuth } from './Auth';
import { CopyButton } from './CopyButton';
import { ProLock } from './ProLock';

interface Idea { title: string; concept: string; angle: string; audience: string; format: string; keywords: string[]; hashtags: string[]; why: string }
interface Ideas { ideas: Idea[]; credits_charged: number; credits_remaining: number; based_on: string }
interface Usage { enabled: boolean; locked?: boolean; remaining: number }

const TONE = { open: 'good', crowded: 'warn', quiet: '', not_enough: '' } as const;

/** "What to make next": is there a speed window, where small channels win with few videos, and (Pro) AI ideas grounded in the same result. */
export function MakeNext({ r }: { r: Exploration }) {
  const clock = useViewerClock();
  const view = clock ? windowView(r.window, clock.tz) : null;
  const gaps = gapPhrases(r.expansion?.items);
  const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  return (
    <section className="dcard mk-next" aria-labelledby="mk-h">
      <header><h2 id="mk-h">What to make next</h2>{view && <span className={`pill ${TONE[view.state]}`}>{view.headline}</span>}</header>
      {r.window === undefined && <p className="note">This saved result was made before the speed-window check existed. Check the keyword again after it refreshes to see it.</p>}
      {view && (
        <div className="mk-window">
          {view.lines.filter(Boolean).map((l) => <p key={l}>{l}</p>)}
          {view.videos.length > 0 && (
            <ul className="mk-videos">
              {view.videos.map((v) => <li key={v.id}><a href={watchUrl(v.id)} target="_blank" rel="noopener noreferrer"><b>{v.title}</b></a><small>{v.line}</small></li>)}
            </ul>
          )}
          <p className="note">Counted from the videos in this one search, up to 50. It shows where a gap may be; it does not promise views.</p>
        </div>
      )}
      {gaps.length > 0 && (
        <div>
          <h3 className="mk-sub">Gaps: small channels win, few videos</h3>
          <div className="chips">
            {gaps.map((g) => <Link key={g.phrase} className="chip" href={`/explore?${new URLSearchParams({ q: g.phrase, country: r.region, lang: r.language })}`}>{g.phrase}<small>{plural(g.small_wins, 'small win')} · {plural(g.videos, 'video')}</small></Link>)}
          </div>
        </div>
      )}
      <MakeIdeas r={r} />
    </section>
  );
}

function MakeIdeas({ r }: { r: Exploration }) {
  const { status, verified } = useAuth();
  const [usage, setUsage] = useState<Usage | null>(null);
  const [ideas, setIdeas] = useState<Ideas | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (status === 'in') authed<Usage>('/api/account/ai/usage').then(setUsage, () => setUsage(null)); }, [status]);
  const here = `${r.q}|${r.region}`;
  useEffect(() => { setIdeas(null); setError(''); }, [here]);

  const plan = async () => {
    setBusy(true); setError('');
    try {
      setIdeas(await authed<Ideas>('/api/account/ai/ideas', { method: 'POST', body: JSON.stringify({ q: r.q, region: r.region, language: r.language, mode: 'any' }) }));
      setUsage(await authed<Usage>('/api/account/ai/usage'));
    } catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); } finally { setBusy(false); }
  };

  if (status === 'loading') return null;
  if (status !== 'in') return <p className="note"><Link href={`/login?next=${encodeURIComponent(`/explore?${new URLSearchParams({ q: r.q, country: r.region, lang: r.language })}`)}`}>Sign in</Link> to get AI video ideas built from this result.</p>;
  if (usage?.locked) return <ProLock what="AI video ideas" />;
  if (usage && !usage.enabled) return <p className="note">AI video ideas are not switched on yet.</p>;
  return (
    <div>
      <h3 className="mk-sub">What should I make? (AI)</h3>
      <p>
        <button type="button" className="btn btn-primary btn-sm" onClick={plan} disabled={busy || !verified || !usage}>{busy ? 'Planning…' : 'Plan 20 video ideas'}</button>
        {' '}<span className="note">Sends this keyword, country and the result’s titles to our AI. {usage ? `${usage.remaining} AI credits left this month.` : ''}</span>
      </p>
      {error && <p role="alert" className="alert bad">{error}</p>}
      {ideas && (
        <>
          <ol className="idea-list">
            {ideas.ideas.map((i) => (
              <li key={i.title} className="tile">
                <b>{i.title}</b>
                <p>{i.concept}</p>
                <p className="note"><b>Angle:</b> {i.angle} · <b>For:</b> {i.audience} · <b>Format:</b> {i.format}</p>
                <p className="note"><b>Why it may work:</b> {i.why}</p>
                <p><CopyButton text={`${i.title}\n${i.concept}\n${i.hashtags.join(' ')}`} label="Copy idea" /></p>
              </li>
            ))}
          </ol>
          <p className="note">{ideas.based_on} {ideas.credits_charged} credits used.</p>
        </>
      )}
    </div>
  );
}
