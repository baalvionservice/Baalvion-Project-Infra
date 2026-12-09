// The parts of the clip maker that are plain arithmetic and text: reading a captions file, choosing a recording format, and framing.

export interface Cue { start: number; end: number; text: string }
export type Shape = '9:16' | '1:1' | 'original';

export const MIN_CLIP = 3;
/** YouTube Shorts run up to three minutes. */
export const MAX_CLIP = 180;
/** What one AI request may carry: about an hour of ordinary speech. */
export const MAX_TRANSCRIPT = 60_000;
export const MAX_CUES = 2500;

const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;
const seconds = (s: string) => {
  const m = TIME.exec(s);
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000;
};

/** Reads an SRT or WebVTT captions file. Anything that is not a timed line of words is skipped. */
export function parseCaptions(file: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of file.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((l) => l.includes('-->'));
    if (at < 0) continue;
    const [from, to] = lines[at].split('-->');
    const start = seconds(from);
    const end = seconds(to ?? '');
    // Tags such as <i> and position codes such as {\an8} are cut out; any angle bracket left over is dropped too.
    const words = lines.slice(at + 1).join(' ').replace(/\{\\[^}]*\}/g, '').split(/<[^<>]*>/).join('');
    const text = words.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    if (start === null || end === null || end <= start || !text) continue;
    cues.push({ start, end, text: text.slice(0, 300) });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** As much of the transcript as one AI request takes, from the beginning. `cut` says that the end was left out. */
export function forAi(cues: Cue[]): { cues: { s: number; e: number; t: string }[]; cut: boolean } {
  const out: { s: number; e: number; t: string }[] = [];
  let size = 0;
  for (const c of cues) {
    size += c.text.length;
    if (size > MAX_TRANSCRIPT || out.length >= MAX_CUES) return { cues: out, cut: true };
    out.push({ s: Math.round(c.start * 10) / 10, e: Math.round(c.end * 10) / 10, t: c.text });
  }
  return { cues: out, cut: false };
}

export const captionAt = (cues: Cue[], time: number) => cues.find((c) => time >= c.start && time < c.end)?.text ?? '';

export const clipProblem = (start: number, end: number, duration: number) => {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) return 'The end must be after the start.';
  if (duration && end > duration + 0.5) return 'The clip runs past the end of the video.';
  if (end - start < MIN_CLIP) return `A clip must be at least ${MIN_CLIP} seconds.`;
  if (end - start > MAX_CLIP) return `A clip can be at most ${MAX_CLIP / 60} minutes.`;
  return '';
};

/** MP4 where the browser can record it, otherwise WebM. YouTube accepts both. */
export function recordingType(supported: (type: string) => boolean): { mime: string; ext: 'mp4' | 'webm' } | null {
  for (const mime of ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']) {
    if (supported(mime)) return { mime, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' };
  }
  return null;
}

/** The output size, and which part of the source fills it. `across` moves the window from the left (0) to the right (1). */
export function frame(width: number, height: number, shape: Shape, across: number) {
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  if (shape === 'original') {
    const k = Math.min(1, 1920 / Math.max(width, height));
    return { w: even(width * k), h: even(height * k), sx: 0, sy: 0, sw: width, sh: height };
  }
  const [w, h] = shape === '9:16' ? [1080, 1920] : [1080, 1080];
  const k = Math.max(w / width, h / height);
  const sw = w / k;
  const sh = h / k;
  return { w, h, sx: (width - sw) * Math.min(1, Math.max(0, across)), sy: (height - sh) / 2, sw, sh };
}

export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
