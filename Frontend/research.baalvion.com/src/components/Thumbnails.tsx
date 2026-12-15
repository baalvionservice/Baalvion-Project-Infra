'use client';

import { ProLock } from './ProLock';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { authed } from '@/lib/auth';
import { check, tones, wrap, type Finding } from '@/lib/thumbnail';
import { useAuth } from './Auth';
import { Proven } from './Proven';
import { VerifyNotice } from './VerifyNotice';

const W = 1280;
const H = 720;
const MAX_FILE = 60 * 1024 * 1024;
const TONE = { good: 'good', watch: 'warn', info: '' } as const;

interface Made { media_type: string; image: string; credits_charged: number; based_on: string }
interface Usage { enabled: boolean; locked?: boolean; pictures?: { enabled: boolean; credits: number; member: boolean }; monthly_credits: number; used: number; remaining: number }
interface Review { summary: string; text_on_picture: string; strengths: string[]; problems: string[]; suggestions: string[]; credits_charged: number; credits_remaining: number; based_on: string }
interface Picture { image: ImageBitmap | HTMLCanvasElement; width: number; height: number; bytes: number | null; type: string | null }
interface Design { text: string; size: number; color: string; outline: string; from: string; to: string; across: 'left' | 'center' | 'right'; down: 'top' | 'middle' | 'bottom'; shade: number }

const START: Design = { text: 'YOUR HEADLINE', size: 120, color: '#ffffff', outline: '#000000', from: '#0b6b4f', to: '#101a16', across: 'left', down: 'bottom', shade: 35 };

/** Fills a w by h area with the picture, cutting the overflow equally from both sides. */
function cover(ctx: CanvasRenderingContext2D, image: CanvasImageSource, iw: number, ih: number, w: number, h: number) {
  const k = Math.max(w / iw, h / ih);
  ctx.drawImage(image, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k);
}

function paint(canvas: HTMLCanvasElement, d: Design, background: ImageBitmap | null, scale: number) {
  canvas.width = W * scale; canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (background) cover(ctx, background, background.width, background.height, W, H);
  else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, d.from); g.addColorStop(1, d.to);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (d.shade > 0 && d.text.trim()) { ctx.fillStyle = `rgba(0,0,0,${d.shade / 100})`; ctx.fillRect(0, 0, W, H); }
  const pad = 64;
  // The headline shrinks until it fits, so nothing is ever cut off.
  let size = d.size; let lines: string[] = [];
  for (;;) {
    ctx.font = `800 ${size}px Arial, Helvetica, sans-serif`;
    lines = wrap(d.text.trim(), W - pad * 2, (s) => ctx.measureText(s).width);
    const fits = lines.length * size * 1.12 <= H - pad * 2 && lines.every((l) => ctx.measureText(l).width <= W - pad * 2);
    if (fits || size <= 24) break;
    size -= 4;
  }
  const lh = size * 1.12;
  const top = d.down === 'top' ? pad : d.down === 'bottom' ? H - pad - lines.length * lh : (H - lines.length * lh) / 2;
  const x = d.across === 'left' ? pad : d.across === 'right' ? W - pad : W / 2;
  ctx.textAlign = d.across; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.16; ctx.strokeStyle = d.outline; ctx.fillStyle = d.color;
  lines.forEach((l, i) => { ctx.strokeText(l, x, top + i * lh); ctx.fillText(l, x, top + i * lh); });
}

/** A copy of the picture at a given width, keeping its shape. */
function resized(p: Picture, width: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width)); c.height = Math.max(1, Math.round((width * p.height) / p.width));
  const ctx = c.getContext('2d');
  if (ctx) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(p.image, 0, 0, c.width, c.height); }
  return c;
}

function Preview({ picture, width, label }: { picture: Picture; width: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    const small = resized(picture, width * 2);
    target.width = small.width; target.height = small.height;
    target.getContext('2d')?.drawImage(small, 0, 0);
  }, [picture, width]);
  return (
    <figure style={{ margin: 0, flex: `0 1 ${width}px`, minWidth: 0 }}>
      <canvas ref={ref} role="img" aria-label={`Preview: ${label}`} style={{ width, maxWidth: '100%', height: 'auto', borderRadius: 8, display: 'block' }} />
      <figcaption className="note" style={{ marginTop: 6 }}>{label}</figcaption>
    </figure>
  );
}

export function Thumbnails() {
  const router = useRouter();
  const { status, verified } = useAuth();
  const [design, setDesign] = useState<Design>(START);
  const [background, setBackground] = useState<ImageBitmap | null>(null);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [title, setTitle] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wanted, setWanted] = useState('');
  const [making, setMaking] = useState(false);
  const [made, setMade] = useState('');
  const [video, setVideo] = useState('');
  const [step, setStep] = useState('');
  const [about, setAbout] = useState('');
  const [mine, setMine] = useState<string | null>(null);
  const board = useRef<HTMLCanvasElement>(null);

  const loadUsage = useCallback(() => { authed<Usage>('/api/account/ai/usage').then(setUsage).catch(() => setUsage(null)); }, []);
  useEffect(() => {
    if (status === 'out') router.replace('/login?next=%2Fthumbnails');
    if (status === 'in') loadUsage();
  }, [status, router, loadUsage]);
  useEffect(() => {
    if (!board.current) return;
    paint(board.current, design, background, 1);
    // A small copy for the side-by-side view. It never leaves the device.
    const small = document.createElement('canvas');
    paint(small, design, background, 0.25);
    setMine(small.toDataURL('image/jpeg', 0.85));
  }, [design, background, status]);

  const set = <K extends keyof Design>(k: K, v: Design[K]) => setDesign((d) => ({ ...d, [k]: v }));

  async function open(file: File | undefined, then: (image: ImageBitmap, file: File) => void) {
    if (!file) return;
    setError('');
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type) || file.size > MAX_FILE) { setError('Choose a JPG, PNG, WebP or GIF picture under 60 MB.'); return; }
    try { then(await createImageBitmap(file), file); } catch { setError('That picture could not be opened.'); }
  }

  function inspect(p: Picture) {
    const sample = resized(p, 96);
    const data = sample.getContext('2d')?.getImageData(0, 0, sample.width, sample.height).data;
    setPicture(p); setReview(null); setError('');
    setFindings(check({ width: p.width, height: p.height, bytes: p.bytes, type: p.type, ...tones(data ?? []) }));
  }

  function checkDesign() {
    const copy = document.createElement('canvas');
    paint(copy, design, background, 1);
    inspect({ image: copy, width: W, height: H, bytes: null, type: null });
  }

  function download(type: 'image/png' | 'image/jpeg', scale: number) {
    const out = document.createElement('canvas');
    paint(out, design, background, scale);
    out.toBlob((blob) => {
      if (!blob) { setError('This browser could not save a picture that large. Try the smaller size.'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `thumbnail-${out.width}x${out.height}.${type === 'image/png' ? 'png' : 'jpg'}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    }, type, 0.92);
  }

  async function reviewOf(p: Picture, about: string) {
    setBusy(true); setError(''); setReview(null);
    try {
      // Shrunk before it is sent: enough to judge, and quick to upload.
      let width = Math.min(1280, p.width); let quality = 0.85;
      let image = resized(p, width).toDataURL('image/jpeg', quality).split(',')[1] ?? '';
      while (image.length > 880_000 && width > 320) {
        width = Math.round(width * 0.8); quality = Math.max(0.55, quality - 0.1);
        image = resized(p, width).toDataURL('image/jpeg', quality).split(',')[1] ?? '';
      }
      setReview(await authed<Review>('/api/account/ai/thumbnail', { method: 'POST', body: JSON.stringify({ media_type: 'image/jpeg', image, ...(about.trim() ? { title: about.trim() } : {}) }) }));
      loadUsage();
    } catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); }
    setBusy(false);
  }

  /** Buys one AI background and puts it behind the headline. */
  async function order(prompt: string) {
    const out = await authed<Made>('/api/account/ai/thumbnail-image', { method: 'POST', body: JSON.stringify({ prompt }) });
    const bytes = Uint8Array.from(atob(out.image), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: out.media_type }));
    setBackground(image);
    setMade(`${out.based_on} ${out.credits_charged} credits used.`);
    loadUsage();
    return image;
  }

  async function makeBackground() {
    setMaking(true); setError(''); setMade('');
    try { await order(wanted.trim()); } catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); }
    setMaking(false);
  }

  /** One press: a background for this video, the title on top, the checks, and the AI's suggestions. */
  async function makeAll() {
    const about = video.trim();
    setAbout(about);
    setMaking(true); setError(''); setMade(''); setPicture(null); setReview(null); setStep('Making your picture…');
    try {
      const image = await order(wanted.trim().length >= 5 ? wanted.trim() : `An eye-catching scene for a YouTube video about: ${about}`);
      const next = { ...design, text: about };
      setDesign(next); setTitle(about);
      const copy = document.createElement('canvas');
      paint(copy, next, image, 1);
      const done: Picture = { image: copy, width: W, height: H, bytes: null, type: null };
      inspect(done);
      if (usage?.enabled) { setStep('Looking at it for suggestions…'); await reviewOf(done, about); }
    } catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); }
    setStep(''); setMaking(false);
  }

  // The longest word of the title is the best guess at its topic; it shows in the box, where it can be changed.
  const suggest = about.split(/[^\p{L}\p{M}\p{N}]+/u).reduce((best, w) => (w.length > best.length ? w : best), '');

  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  const off = usage !== null && !usage.enabled;

  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh' }}>
      <span className="kicker">Thumbnails</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>Make a thumbnail and check it</h1>
      <p style={{ marginTop: 12, color: 'var(--muted)', maxWidth: 720 }}>Making and checking happen on your own device: your pictures are not uploaded. Only the AI buttons send anything, and only when you press them.</p>
      <VerifyNotice />
      {error && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>}

      <section className="card" style={{ marginTop: 28 }} aria-labelledby="make-h">
        <h2 id="make-h" style={{ fontSize: 22, marginTop: 0 }}>Make</h2>
        <canvas ref={board} role="img" aria-label={`Your thumbnail design: ${design.text}`} style={{ width: '100%', maxWidth: 760, height: 'auto', borderRadius: 12, marginTop: 14, display: 'block' }} />
        {usage?.pictures?.enabled && !usage.pictures.member && (
          <p className="alert" style={{ marginTop: 18 }}>Paid members can make a finished thumbnail with AI in one press, with suggestions to improve it. <Link href="/plan">See plans</Link></p>
        )}
        {usage?.pictures?.enabled && usage.pictures.member && (
          <div className="form-grid" style={{ marginTop: 18 }}>
            <label>What is your video called?<input className="input" maxLength={80} value={video} onChange={(e) => setVideo(e.target.value.replace(/[<>]/g, ''))} placeholder="Stop overspending in five steps" /></label>
            <button className="btn btn-primary" disabled={!verified || making || busy || video.trim().length < 3} onClick={makeAll}>{making && step ? step : 'Make my thumbnail'}</button>
            <p className="note">One press makes a background picture, puts your title on it, checks it{usage.enabled ? ' and suggests changes' : ''}. A picture uses {usage.pictures.credits} credits{usage.enabled ? ', and the suggestions use a few more' : ''}.</p>
            <label>Or describe a background and let AI make it<input className="input" maxLength={400} value={wanted} onChange={(e) => setWanted(e.target.value.replace(/[<>]/g, ''))} placeholder="A calm desk with a piggy bank, morning light" /></label>
            <button className="btn" disabled={!verified || making || wanted.trim().length < 5} onClick={makeBackground}>{making && !step ? 'Making your picture…' : `Make picture (${usage.pictures.credits} credits)`}</button>
            <p className="note">Your title or description is sent to our AI image service{usage.enabled ? '; for suggestions, a smaller copy of the thumbnail goes to our AI provider' : ''}. You have {usage.remaining} of {usage.monthly_credits} credits left this month. Nothing is charged for a picture that does not arrive.</p>
            {made && <p className="note" role="status">{made}</p>}
          </div>
        )}
        <div className="form-grid thumb-controls">
          <label className="wide">Headline<textarea className="input" rows={2} maxLength={80} value={design.text} onChange={(e) => set('text', e.target.value)} /></label>
          <label>Background picture (optional)<input className="input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { open(e.target.files?.[0], (img) => setBackground(img)); e.target.value = ''; }} /></label>
          <label>Largest letter size<input type="range" min={48} max={220} step={4} value={design.size} onChange={(e) => set('size', Number(e.target.value))} /></label>
          <label>Darken behind the words<input type="range" min={0} max={80} step={5} value={design.shade} onChange={(e) => set('shade', Number(e.target.value))} /></label>
          <label>Across<select className="input" value={design.across} onChange={(e) => set('across', e.target.value as Design['across'])}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
          <label>Down<select className="input" value={design.down} onChange={(e) => set('down', e.target.value as Design['down'])}><option value="top">Top</option><option value="middle">Middle</option><option value="bottom">Bottom</option></select></label>
          <label>Letters<input type="color" value={design.color} onChange={(e) => set('color', e.target.value)} /></label>
          <label>Letter edge<input type="color" value={design.outline} onChange={(e) => set('outline', e.target.value)} /></label>
          {!background && <label>Background colour 1<input type="color" value={design.from} onChange={(e) => set('from', e.target.value)} /></label>}
          {!background && <label>Background colour 2<input type="color" value={design.to} onChange={(e) => set('to', e.target.value)} /></label>}
        </div>
        <p style={{ marginTop: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => download('image/jpeg', 3)}>Download JPG 3840 × 2160</button>
          <button className="btn" onClick={() => download('image/png', 1)}>Download PNG 1280 × 720</button>
          <button className="btn" onClick={checkDesign}>Check this design</button>
          {background && <button className="btn" onClick={() => setBackground(null)}>Remove background picture</button>}
        </p>
        <p className="note" style={{ marginTop: 8 }}>Use only pictures you have the right to use. A small background picture will still look soft at the larger size.</p>
      </section>

      <Proven suggest={suggest} mine={mine} />

      <section className="card" style={{ marginTop: 24 }} aria-labelledby="check-h">
        <h2 id="check-h" style={{ fontSize: 22, marginTop: 0 }}>Check</h2>
        <div className="form-grid" style={{ marginTop: 14 }}>
          <label>A finished thumbnail from your device<input className="input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { open(e.target.files?.[0], (img, f) => inspect({ image: img, width: img.width, height: img.height, bytes: f.size, type: f.type })); e.target.value = ''; }} /></label>
        </div>
        {!picture && <p className="note" style={{ marginTop: 10 }}>Choose a file, or press “Check this design” above.</p>}
        {picture && (
          <>
            <h3 style={{ marginTop: 20 }}>How small it gets</h3>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 10, alignItems: 'flex-end' }}>
              <Preview picture={picture} width={360} label="Search results on a computer" />
              <Preview picture={picture} width={168} label="Suggested list" />
              <Preview picture={picture} width={120} label="Small phone list" />
            </div>
            <div style={{ marginTop: 18, display: 'grid', gap: 12 }}>
              {findings.map((f) => (
                <div key={f.title} className="tile"><span className={`pill ${TONE[f.level]}`}>{f.level === 'good' ? 'Good' : f.level === 'watch' ? 'Watch' : 'Note'}</span><b style={{ fontSize: 17, display: 'block', marginTop: 8 }}>{f.title}</b><p style={{ marginTop: 4, color: 'var(--muted)', fontSize: 15 }}>{f.detail}</p></div>
              ))}
            </div>
            <h3 style={{ marginTop: 24 }}>AI review</h3>
            {usage?.locked ? <ProLock what="The AI review" /> : off ? <p className="alert warn" style={{ marginTop: 10 }}>The AI review is not switched on yet. The checks above work without it.</p> : (
              <>
                <p className="note">Sends a smaller copy of this picture and the title to our AI provider. We do not keep the picture. It uses AI credits{usage ? ` (${usage.remaining} of ${usage.monthly_credits} left this month)` : ''}.</p>
                <div className="form-grid" style={{ marginTop: 10 }}>
                  <label>Video title (optional)<input className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value.replace(/[<>]/g, ''))} /></label>
                  <button className="btn btn-primary" disabled={!verified || busy || !usage} onClick={() => { if (picture) reviewOf(picture, title); }}>{busy ? 'Looking…' : 'Review with AI'}</button>
                </div>
              </>
            )}
            {review && (
              <div style={{ marginTop: 18 }} role="status">
                <p><b>{review.summary}</b></p>
                {review.text_on_picture && <p className="note">Words it could read: {review.text_on_picture}</p>}
                {([['What works', review.strengths], ['What gets in the way', review.problems], ['Changes to try', review.suggestions]] as const).map(([head, list]) => list.length > 0 && (
                  <div key={head}><h4 style={{ marginTop: 14 }}>{head}</h4><ul>{list.map((x) => <li key={x} style={{ margin: '6px 0' }}>{x}</li>)}</ul></div>
                ))}
                <p className="note" style={{ marginTop: 10 }}>{review.based_on} {review.credits_charged} {review.credits_charged === 1 ? 'credit' : 'credits'} used.</p>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
