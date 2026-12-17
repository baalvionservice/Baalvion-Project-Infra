'use client';

import { ProLock } from './ProLock';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { COUNTRIES, languageFor } from '@/lib/countries';
import { check, tones, type Finding } from '@/lib/thumbnail';
import { checkTitle, TITLE } from '@/lib/title';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';

const TONE = { good: 'good', watch: 'warn', info: '' } as const;
const LEVEL = { good: 'Good', watch: 'Watch', info: 'Note' } as const;
const AXES = [['clarity', 'Clarity'], ['curiosity', 'Curiosity'], ['emotion', 'Emotional appeal'], ['readability', 'Readability'], ['relevance', 'Relevance']] as const;
const MAX_FILE = 60 * 1024 * 1024;

interface TitleOpinion {
  summary: string; scores: Record<string, { rating: 'strong' | 'fair' | 'weak'; note: string }>; rewrites: string[];
  peers: { sample: number; enough: boolean; median_length?: number; with_number_pct?: number; with_question_pct?: number; with_keyword_pct?: number } | null;
  credits_charged: number; credits_remaining: number; based_on: string;
}
interface PictureReview { summary: string; text_on_picture: string; strengths: string[]; problems: string[]; suggestions: string[]; credits_charged: number; based_on: string }
interface Usage { enabled: boolean; locked?: boolean; monthly_credits: number; remaining: number }

/** A copy of the picture at a given width, keeping its shape. */
function resized(img: ImageBitmap, width: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width)); c.height = Math.max(1, Math.round((width * img.height) / img.width));
  const ctx = c.getContext('2d');
  if (ctx) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, c.width, c.height); }
  return c;
}

function Pills({ list }: { list: Finding[] }) {
  return (
    <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
      {list.map((f) => (
        <div key={f.title} className="tile"><span className={`pill ${TONE[f.level]}`}>{LEVEL[f.level]}</span><b style={{ fontSize: 16, display: 'block', marginTop: 6 }}>{f.title}</b><p style={{ margin: '4px 0 0' }}>{f.detail}</p></div>
      ))}
    </div>
  );
}

/** One card, as a viewer sees it in a list: the picture and the title cut where a list would cut them. */
function ListCard({ src, title, width, label }: { src: string | null; title: string; width: number; label: string }) {
  return (
    <figure style={{ margin: 0, flex: `0 1 ${width}px`, minWidth: 0 }}>
      <div style={{ width, maxWidth: '100%', aspectRatio: '16 / 9', background: 'var(--line)', borderRadius: 8, overflow: 'hidden' }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the person's own file */}
        {src ? <img src={src} alt="Your thumbnail" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <span className="note" style={{ display: 'block', padding: 12 }}>Add a picture to see it here.</span>}
      </div>
      <p style={{ margin: '8px 0 0', fontWeight: 650, fontSize: width < 200 ? 13 : 15, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{title || 'Your title appears here'}</p>
      <figcaption className="note" style={{ marginTop: 6 }}>{label}</figcaption>
    </figure>
  );
}

/** Title and thumbnail side by side, with the checks that run on this device and one optional AI opinion of both. */
export function Analyzer() {
  const router = useRouter();
  const { status, verified } = useAuth();
  const [title, setTitle] = useState(''); const [keyword, setKeyword] = useState(''); const [region, setRegion] = useState('US');
  const [file, setFile] = useState<ImageBitmap | null>(null); const [src, setSrc] = useState<string | null>(null); const [findings, setFindings] = useState<Finding[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [opinion, setOpinion] = useState<TitleOpinion | null>(null); const [review, setReview] = useState<PictureReview | null>(null);

  const loadUsage = useCallback(() => { authed<Usage>('/api/account/ai/usage').then(setUsage).catch(() => setUsage(null)); }, []);
  useEffect(() => {
    if (status === 'out') router.replace('/login?next=%2Fanalyzer');
    if (status === 'in') loadUsage();
  }, [status, router, loadUsage]);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setKeyword((p.get('q') ?? '').replace(/[<>]/g, '').slice(0, 80));
    if (/^[A-Z]{2}$/.test(p.get('country') ?? '')) setRegion(String(p.get('country')));
  }, []);

  const titleFindings = checkTitle(title, keyword);

  async function pick(f: File | undefined) {
    if (!f) return;
    setError(''); setReview(null);
    if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type) || f.size > MAX_FILE) { setError('Choose a JPG, PNG, WebP or GIF picture under 60 MB.'); return; }
    try {
      const img = await createImageBitmap(f);
      const sample = resized(img, 96);
      const data = sample.getContext('2d')?.getImageData(0, 0, sample.width, sample.height).data;
      setFile(img); setFindings(check({ width: img.width, height: img.height, bytes: f.size, type: f.type, ...tones(data ?? []) }));
      setSrc(resized(img, 640).toDataURL('image/jpeg', 0.85));
    } catch { setError('That picture could not be opened.'); }
  }

  async function analyse(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setOpinion(null); setReview(null);
    try {
      setOpinion(await authed<TitleOpinion>('/api/account/ai/title-check', { method: 'POST', body: JSON.stringify({ title: title.trim(), ...(keyword.trim().length >= 2 ? { q: keyword.trim(), region, language: languageFor(region) } : {}) }) }));
      if (file) {
        // Shrunk before it is sent: enough to judge, and quick to upload. Never stored.
        let width = Math.min(1280, file.width); let quality = 0.85;
        let image = resized(file, width).toDataURL('image/jpeg', quality).split(',')[1] ?? '';
        while (image.length > 880_000 && width > 320) { width = Math.round(width * 0.8); quality = Math.max(0.55, quality - 0.1); image = resized(file, width).toDataURL('image/jpeg', quality).split(',')[1] ?? ''; }
        setReview(await authed<PictureReview>('/api/account/ai/thumbnail', { method: 'POST', body: JSON.stringify({ media_type: 'image/jpeg', image, title: title.trim() }) }));
      }
      loadUsage();
    } catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); loadUsage(); }
    setBusy(false);
  }

  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  const off = usage !== null && !usage.enabled;
  const peers = opinion?.peers;

  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh' }}>
      <span className="kicker">Title and thumbnail</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>Check your title and thumbnail together</h1>
      <p style={{ marginTop: 12, color: 'var(--muted)', maxWidth: 720 }}>Type a title, add a thumbnail, and see them the way a viewer does in a list. The checks run on this device and your picture is not uploaded. The optional AI opinion sends the title, and the picture if you added one, only when you press the button. Nothing here predicts clicks.</p>
      <VerifyNotice />
      {error && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>}

      <form className="card" style={{ marginTop: 24 }} onSubmit={analyse} aria-labelledby="an-h">
        <h2 id="an-h" style={{ fontSize: 22, marginTop: 0 }}>Your video</h2>
        <div className="form-grid">
          <label style={{ gridColumn: '1 / -1' }}>Title
            <input className="input" name="title" required minLength={5} maxLength={TITLE.max} value={title} onChange={(e) => setTitle(e.target.value.replace(/[<>]/g, ''))} placeholder="How to stop overspending in 5 steps" />
            <small className="note">{[...title].length} of {TITLE.max} characters</small>
          </label>
          <label>Keyword you are aiming at (optional)<input className="input" name="q" maxLength={80} value={keyword} onChange={(e) => setKeyword(e.target.value.replace(/[<>]/g, ''))} placeholder="stop overspending" /></label>
          <label>Country<select className="input" name="region" value={region} onChange={(e) => setRegion(e.target.value)}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
          <label>Thumbnail from your device (optional)<input className="input" type="file" name="picture" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => pick(e.target.files?.[0])} /></label>
        </div>

        <h3 style={{ marginTop: 22 }}>How it looks in a list</h3>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', marginTop: 10, alignItems: 'flex-start' }}>
          <ListCard src={src} title={title} width={320} label="Search results on a computer" />
          <ListCard src={src} title={title} width={168} label="Phone list" />
        </div>
        <p className="note" style={{ marginTop: 10 }}>Lists cut long titles after about two lines. The exact point depends on the device.</p>

        <h3 style={{ marginTop: 22 }}>AI opinion of both</h3>
        {usage?.locked ? <ProLock what="The AI opinion" /> : off ? <p className="alert warn" style={{ marginTop: 10 }}>The AI opinion is not switched on yet. The checks below work without it.</p> : (
          <>
            <p className="note">Uses AI credits{usage ? ` (${usage.remaining} of ${usage.monthly_credits} left this month)` : ''}. With a keyword it also reads a real search for it, so the opinion sits beside what viewers of that topic already see.</p>
            <p style={{ marginTop: 10 }}><button className="btn btn-primary" disabled={!verified || busy || !usage || title.trim().length < 5}>{busy ? 'Reading…' : file ? 'Review title and thumbnail' : 'Review title'}</button></p>
          </>
        )}
      </form>

      {opinion && (
        <section className="card" style={{ marginTop: 24 }} aria-labelledby="op-h" role="status">
          <h2 id="op-h" style={{ fontSize: 22, marginTop: 0 }}>AI opinion of the title</h2>
          <p><b>{opinion.summary}</b></p>
          <div className="table-wrap"><table>
            <thead><tr><th scope="col">Reading</th><th scope="col">Rating</th><th scope="col">Why</th></tr></thead>
            <tbody>{AXES.map(([k, l]) => <tr key={k}><th scope="row">{l}</th><td><span className={`pill ${opinion.scores[k].rating === 'strong' ? 'good' : opinion.scores[k].rating === 'weak' ? 'warn' : ''}`}>{opinion.scores[k].rating}</span></td><td>{opinion.scores[k].note}</td></tr>)}</tbody>
          </table></div>
          {opinion.rewrites.length > 0 && <><h3 style={{ marginTop: 18 }}>Other ways to word it</h3><ul>{opinion.rewrites.map((t) => <li key={t} style={{ margin: '6px 0' }}>{t}</li>)}</ul></>}
          {peers && (peers.enough ? (
            <p className="note" style={{ marginTop: 12 }}>Counted from the {peers.sample} videos in a real search for “{keyword}”: the middle title is {peers.median_length} characters long, {peers.with_number_pct}% have a number, {peers.with_question_pct}% ask a question and {peers.with_keyword_pct}% contain the keyword. Yours is {[...title].length} characters.</p>
          ) : <p className="note" style={{ marginTop: 12 }}>Only {peers.sample} videos in that search, too few to compare titles fairly.</p>)}
          <p className="note" style={{ marginTop: 10 }}>{opinion.based_on} {opinion.credits_charged} {opinion.credits_charged === 1 ? 'credit' : 'credits'} used.</p>
        </section>
      )}

      {review && (
        <section className="card" style={{ marginTop: 24 }} aria-labelledby="rv-h" role="status">
          <h2 id="rv-h" style={{ fontSize: 22, marginTop: 0 }}>AI opinion of the thumbnail</h2>
          <p><b>{review.summary}</b></p>
          {review.text_on_picture && <p className="note">Words it could read: {review.text_on_picture}</p>}
          {([['What works', review.strengths], ['What gets in the way', review.problems], ['Changes to try', review.suggestions]] as const).map(([head, list]) => list.length > 0 && (
            <div key={head}><h3 style={{ marginTop: 14, fontSize: 16 }}>{head}</h3><ul>{list.map((x) => <li key={x} style={{ margin: '6px 0' }}>{x}</li>)}</ul></div>
          ))}
          <p className="note" style={{ marginTop: 10 }}>{review.based_on} {review.credits_charged} {review.credits_charged === 1 ? 'credit' : 'credits'} used.</p>
        </section>
      )}

      <section className="card" style={{ marginTop: 24 }} aria-labelledby="ct-h">
        <h2 id="ct-h" style={{ fontSize: 22, marginTop: 0 }}>Checks on the title</h2>
        {title.trim() ? <Pills list={titleFindings} /> : <p className="note">Type a title to see them.</p>}
      </section>
      <section className="card" style={{ marginTop: 24 }} aria-labelledby="cp-h">
        <h2 id="cp-h" style={{ fontSize: 22, marginTop: 0 }}>Checks on the thumbnail</h2>
        {file ? <Pills list={findings} /> : <p className="note">Add a picture to check its size, shape, format, weight, brightness and contrast.</p>}
      </section>
    </div>
  );
}
