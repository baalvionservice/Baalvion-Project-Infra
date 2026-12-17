'use client';

import { ProLock } from './ProLock';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { authed } from '@/lib/auth';
import { captionAt, clipProblem, clock, forAi, frame, parseCaptions, recordingType, MAX_CLIP, type Cue, type Shape } from '@/lib/clips';
import { wrap } from '@/lib/thumbnail';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';

interface Clip { id: number; start: number; end: number; title: string; why: string; file?: { url: string; name: string; mb: string } }
interface Usage { enabled: boolean; locked?: boolean; monthly_credits: number; remaining: number }
interface Moments { moments: { start: number; end: number; title: string; why: string }[]; credits_charged: number; based_on: string }

/** Draws one moment of the video, with its caption, in the chosen shape. */
function draw(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, shape: Shape, across: number, caption: string) {
  const f = frame(video.videoWidth, video.videoHeight, shape, across);
  ctx.drawImage(video, f.sx, f.sy, f.sw, f.sh, 0, 0, f.w, f.h);
  if (!caption) return;
  const size = Math.round(Math.min(f.w, f.h) * 0.062);
  ctx.font = `800 ${size}px Arial, Helvetica, sans-serif`;
  const lines = wrap(caption, f.w * 0.86, (s) => ctx.measureText(s).width).slice(-3);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.22; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
  const top = f.h * 0.78 - (lines.length * size * 1.15) / 2;
  lines.forEach((l, i) => { ctx.strokeText(l, f.w / 2, top + i * size * 1.15); ctx.fillText(l, f.w / 2, top + i * size * 1.15); });
}

const seek = (video: HTMLVideoElement, to: number) => new Promise<void>((done) => {
  if (Math.abs(video.currentTime - to) < 0.01) return done();
  video.addEventListener('seeked', () => done(), { once: true });
  video.currentTime = to;
});

export function Clips() {
  const router = useRouter();
  const { status, verified } = useAuth();
  const [source, setSource] = useState<{ url: string; name: string } | null>(null);
  const [duration, setDuration] = useState(0);
  const [cues, setCues] = useState<Cue[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [shape, setShape] = useState<Shape>('9:16');
  const [across, setAcross] = useState(0.5);
  const [captions, setCaptions] = useState(true);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [finding, setFinding] = useState(false);
  const [cutting, setCutting] = useState<{ id: number; done: number } | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sound = useRef<{ context: AudioContext; node: MediaElementAudioSourceNode; el: HTMLVideoElement } | null>(null);
  const stopper = useRef<(() => void) | null>(null);
  const next = useRef(1);

  const loadUsage = useCallback(() => { authed<Usage>('/api/account/ai/usage').then(setUsage).catch(() => setUsage(null)); }, []);
  useEffect(() => {
    if (status === 'out') router.replace('/login?next=%2Fclips');
    if (status === 'in') loadUsage();
  }, [status, router, loadUsage]);
  useEffect(() => () => { stopper.current?.(); }, []);

  const preview = useCallback(() => {
    const v = video.current; const c = canvas.current;
    if (!v || !c || !v.videoWidth) return;
    const f = frame(v.videoWidth, v.videoHeight, shape, across);
    if (c.width !== f.w || c.height !== f.h) { c.width = f.w; c.height = f.h; }
    const ctx = c.getContext('2d');
    if (ctx) draw(ctx, v, shape, across, captions ? captionAt(cues, v.currentTime) : '');
  }, [shape, across, captions, cues]);
  useEffect(() => { if (!cutting) preview(); }, [preview, cutting]);

  function openVideo(file: File | undefined) {
    if (!file) return;
    setError(''); setNote('');
    if (source) URL.revokeObjectURL(source.url);
    sound.current = null;
    setSource({ url: URL.createObjectURL(file), name: file.name }); setDuration(0); setClips([]);
  }

  async function openCaptions(file: File | undefined) {
    if (!file) return;
    setError(''); setNote('');
    if (file.size > 2_000_000) { setError('That captions file is too large.'); return; }
    const read = parseCaptions(await file.text());
    if (!read.length) { setError('No timed captions were found. Choose an .srt or .vtt file.'); setCues([]); return; }
    setCues(read); setNote(`${read.length} caption lines read.`);
  }

  async function find() {
    setFinding(true); setError(''); setNote('');
    try {
      const part = forAi(cues);
      const out = await authed<Moments>('/api/account/ai/clips', { method: 'POST', body: JSON.stringify({ duration: Math.max(duration, 1), cues: part.cues }) });
      setClips((have) => [...have, ...out.moments.map((m) => ({ id: next.current++, ...m }))]);
      setNote(`${out.based_on} ${out.credits_charged} ${out.credits_charged === 1 ? 'credit' : 'credits'} used.${part.cut ? ' The video is long, so only the first part of the captions was read.' : ''}`);
      loadUsage();
    } catch (err) { setError(err instanceof Error ? err.message : 'That did not work.'); }
    setFinding(false);
  }

  function addHere() {
    const at = Math.floor(video.current?.currentTime ?? 0);
    const start = Math.max(0, Math.min(at, Math.max(0, Math.floor(duration) - 30)));
    setClips((have) => [...have, { id: next.current++, start, end: Math.min(start + 30, Math.floor(duration)), title: '', why: '' }]);
  }

  const change = (id: number, patch: Partial<Clip>) => setClips((have) => have.map((c) => (c.id === id ? { ...c, ...patch, file: undefined } : c)));

  /** Plays the chosen part once and records what is drawn, with the video's own sound. It takes as long as the clip. */
  async function cut(clip: Clip) {
    const v = video.current; const c = canvas.current;
    if (!v || !c || !source) return;
    const type = typeof MediaRecorder === 'undefined' ? null : recordingType((t) => MediaRecorder.isTypeSupported(t));
    if (!type) { setError('This browser cannot record video. Use a current version of Chrome, Edge or Firefox.'); return; }
    setError(''); setCutting({ id: clip.id, done: 0 });
    try {
      v.pause();
      await seek(v, clip.start);
      // The sound goes to the recording only, so cutting is silent. A video element can be tapped once, so the tap is kept.
      if (!sound.current || sound.current.el !== v) { const context = new AudioContext(); sound.current = { context, node: context.createMediaElementSource(v), el: v }; }
      const { context, node } = sound.current;
      await context.resume();
      const out = context.createMediaStreamDestination();
      node.disconnect(); node.connect(out);
      preview();
      const picture = c.captureStream(30);
      const stream = new MediaStream([...picture.getVideoTracks(), ...out.stream.getAudioTracks()]);
      const recorder = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 128_000 });
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('This browser cannot draw video.');
      await new Promise<void>((done, fail) => {
        let frameId = 0;
        const hidden = () => { if (document.hidden) finish(new Error('Cutting stopped because the tab was hidden. Keep this tab in front and try again.')); };
        let over = false;
        function finish(problem?: Error) {
          if (over) return;
          over = true;
          cancelAnimationFrame(frameId);
          document.removeEventListener('visibilitychange', hidden);
          stopper.current = null;
          v!.pause();
          recorder.onstop = () => (problem ? fail(problem) : done());
          if (recorder.state === 'inactive') { if (problem) fail(problem); else done(); } else recorder.stop();
        }
        const step = () => {
          draw(ctx, v, shape, across, captions ? captionAt(cues, v.currentTime) : '');
          setCutting({ id: clip.id, done: Math.min(99, Math.round(((v.currentTime - clip.start) / (clip.end - clip.start)) * 100)) });
          if (v.currentTime >= clip.end || v.ended) finish(); else frameId = requestAnimationFrame(step);
        };
        stopper.current = () => finish(new Error('Cutting was stopped.'));
        document.addEventListener('visibilitychange', hidden);
        recorder.start(1000);
        v.play().then(() => { frameId = requestAnimationFrame(step); }).catch(() => finish(new Error('The video could not be played.')));
      });
      picture.getTracks().forEach((t) => t.stop());
      node.disconnect(); node.connect(context.destination);
      const blob = new Blob(parts, { type: type.mime.split(';')[0] });
      if (blob.size < 1000) throw new Error('Nothing was recorded. Try again with this tab in front.');
      const base = source.name.replace(/\.[a-z0-9]+$/i, '').replace(/[^\w.-]+/g, '-').slice(0, 40) || 'video';
      setClips((have) => have.map((x) => (x.id === clip.id ? { ...x, file: { url: URL.createObjectURL(blob), name: `${base}-clip-${clip.id}.${type.ext}`, mb: (blob.size / 1_048_576).toFixed(1) } } : x)));
    } catch (err) {
      sound.current?.node.disconnect();
      if (sound.current) sound.current.node.connect(sound.current.context.destination);
      setError(err instanceof Error ? err.message : 'That clip could not be made.');
    }
    setCutting(null);
  }

  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  const busy = cutting !== null;

  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh' }}>
      <span className="kicker">Short clips</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>Cut short clips from your video</h1>
      <p style={{ marginTop: 12, color: 'var(--muted)', maxWidth: 720 }}>Your video stays on your device: it is never uploaded. Only if you ask AI to find moments, the words in your captions file are sent.</p>
      <VerifyNotice />
      {error && <p role="alert" className="alert bad" style={{ marginTop: 18 }}>{error}</p>}

      <section className="card" style={{ marginTop: 28 }} aria-labelledby="src-h">
        <h2 id="src-h" style={{ fontSize: 22, marginTop: 0 }}>1. Your video</h2>
        <div className="form-grid thumb-controls">
          <label>Video file from your device<input className="input" type="file" accept="video/mp4,video/webm,video/quicktime" disabled={busy} onChange={(e) => { openVideo(e.target.files?.[0]); e.target.value = ''; }} /></label>
          <label>Captions file (.srt or .vtt, optional)<input className="input" type="file" accept=".srt,.vtt,text/vtt" disabled={busy} onChange={(e) => { openCaptions(e.target.files?.[0]); e.target.value = ''; }} /></label>
        </div>
        <p className="note">Use your own videos, or ones you have permission to use. For a video already on YouTube, YouTube Studio lets you download its captions under Subtitles.</p>
        {note && <p className="note" role="status">{note}</p>}
        {source && (
          <video ref={video} key={source.url} src={encodeURI(source.url)} controls={!busy} playsInline preload="auto" style={{ width: '100%', maxHeight: 320, background: '#000', borderRadius: 12, marginTop: 12 }}
            onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)} onLoadedData={preview} onSeeked={() => { if (!cutting) preview(); }} onTimeUpdate={() => { if (!cutting) preview(); }}
            onError={() => setError('This browser cannot play that video. MP4 (H.264) works in every current browser.')} />
        )}
      </section>

      {source && (
        <section className="card" style={{ marginTop: 24 }} aria-labelledby="look-h">
          <h2 id="look-h" style={{ fontSize: 22, marginTop: 0 }}>2. How the clip looks</h2>
          <div className="form-grid thumb-controls">
            <label>Shape<select className="input" value={shape} disabled={busy} onChange={(e) => setShape(e.target.value as Shape)}><option value="9:16">Tall 9:16 (Shorts)</option><option value="1:1">Square 1:1</option><option value="original">As it is</option></select></label>
            {shape !== 'original' && <label>Which part to keep: left to right<input type="range" min={0} max={1} step={0.01} value={across} disabled={busy} onChange={(e) => setAcross(Number(e.target.value))} /></label>}
            <label className="check"><input type="checkbox" checked={captions} disabled={busy || !cues.length} onChange={(e) => setCaptions(e.target.checked)} />Put the captions on the picture{cues.length ? '' : ' (needs a captions file)'}</label>
          </div>
          <canvas ref={canvas} role="img" aria-label="Preview of the clip" style={{ display: 'block', maxWidth: '100%', maxHeight: 420, marginTop: 14, borderRadius: 12, background: '#000' }} />
        </section>
      )}

      {source && (
        <section className="card" style={{ marginTop: 24 }} aria-labelledby="clip-h">
          <h2 id="clip-h" style={{ fontSize: 22, marginTop: 0 }}>3. Choose and cut</h2>
          <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
            <button className="btn" disabled={busy || !duration || clips.length >= 20} onClick={addHere}>Add a clip from here</button>
            {usage?.enabled && !usage.locked && <button className="btn btn-primary" disabled={!verified || busy || finding || !cues.length || !duration} onClick={find}>{finding ? 'Reading…' : 'Find moments with AI'}</button>}
          </p>
          {usage?.locked ? <ProLock what="Finding moments with AI" /> : usage?.enabled
            ? <p className="note">AI reads your captions and suggests moments. It uses AI credits by length, about 1 for each minute or two of talking ({usage.remaining} of {usage.monthly_credits} left this month).{cues.length ? '' : ' Add a captions file first.'}</p>
            : usage && <p className="note">Finding moments with AI is not switched on yet. Choosing and cutting clips yourself works without it.</p>}
          <p className="note">Cutting plays the part once, silently, and takes as long as the clip. Keep this tab in front until it finishes. Clips can be up to {MAX_CLIP / 60} minutes.</p>
          <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
            {clips.map((c) => {
              const problem = clipProblem(c.start, c.end, duration);
              return (
                <div key={c.id} className="tile">
                  <b style={{ fontSize: 17, display: 'block' }}>{c.title || `Clip ${c.id}`}</b>
                  {c.why && <p style={{ marginTop: 4, color: 'var(--muted)', fontSize: 15 }}>{c.why}</p>}
                  <div className="form-grid thumb-controls">
                    <label>Start (seconds, {clock(c.start || 0)})<input className="input" type="number" min={0} step={0.5} value={Number.isFinite(c.start) ? c.start : ''} disabled={busy} onChange={(e) => change(c.id, { start: e.target.valueAsNumber })} /></label>
                    <label>End (seconds, {clock(c.end || 0)})<input className="input" type="number" min={0} step={0.5} value={Number.isFinite(c.end) ? c.end : ''} disabled={busy} onChange={(e) => change(c.id, { end: e.target.valueAsNumber })} /></label>
                  </div>
                  {problem && <p className="note" role="status">{problem}</p>}
                  <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
                    <button className="btn" disabled={busy} onClick={() => { if (video.current) video.current.currentTime = c.start || 0; }}>Show start</button>
                    <button className="btn btn-primary" disabled={busy || Boolean(problem)} onClick={() => cut(c)}>{cutting?.id === c.id ? `Cutting… ${cutting.done}%` : 'Cut this clip'}</button>
                    {cutting?.id === c.id && <button className="btn" onClick={() => stopper.current?.()}>Stop</button>}
                    {c.file && <a className="btn" href={c.file.url} download={c.file.name}>Download ({c.file.mb} MB)</a>}
                    <button className="btn btn-quiet" disabled={busy} onClick={() => setClips((have) => have.filter((x) => x.id !== c.id))}>Remove</button>
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
