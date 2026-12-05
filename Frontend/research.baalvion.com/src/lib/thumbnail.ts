// Plain checks on a thumbnail, worked out in the browser. The size rules are YouTube's own (support.google.com/youtube/answer/72431,
// read 4 December 2026). The brightness and contrast notes are our rough measure, not a YouTube rule.
export interface Facts { width: number; height: number; bytes: number | null; type: string | null; brightness: number; contrast: number }
export interface Finding { level: 'good' | 'watch' | 'info'; title: string; detail: string }

export const YOUTUBE = { best: { width: 3840, height: 2160 }, minWidth: 640, maxBytes: 50 * 1024 * 1024, types: ['image/jpeg', 'image/png'] };

/** Average brightness and how far the pixels spread around it, both 0 to 255, from RGBA pixel data. */
export function tones(rgba: ArrayLike<number>): { brightness: number; contrast: number } {
  const n = Math.floor(rgba.length / 4);
  if (!n) return { brightness: 0, contrast: 0 };
  let sum = 0; let squares = 0;
  for (let i = 0; i < n * 4; i += 4) {
    const y = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    sum += y; squares += y * y;
  }
  const mean = sum / n;
  return { brightness: Math.round(mean), contrast: Math.round(Math.sqrt(Math.max(0, squares / n - mean * mean))) };
}

export function check(f: Facts): Finding[] {
  const out: Finding[] = [];
  const size = `${f.width} × ${f.height}`;
  if (f.width < YOUTUBE.minWidth) out.push({ level: 'watch', title: 'Too narrow for YouTube', detail: `It is ${size}. YouTube asks for at least ${YOUTUBE.minWidth} pixels of width.` });
  else if (f.width < 1280) out.push({ level: 'watch', title: 'Small picture', detail: `It is ${size}. It can look soft on large screens; YouTube recommends ${YOUTUBE.best.width} × ${YOUTUBE.best.height}.` });
  else if (f.width < YOUTUBE.best.width) out.push({ level: 'info', title: 'Size is usable', detail: `It is ${size}. YouTube now recommends ${YOUTUBE.best.width} × ${YOUTUBE.best.height} for the sharpest result on televisions.` });
  else out.push({ level: 'good', title: 'Full size', detail: `It is ${size}.` });
  const wide = Math.abs(f.width / f.height - 16 / 9) < 0.02;
  out.push(wide ? { level: 'good', title: 'Shape is 16:9', detail: 'It fills the YouTube player without bars.' } : { level: 'watch', title: 'Shape is not 16:9', detail: 'YouTube asks for 16:9. Other shapes get bars or are cut.' });
  if (f.type && !YOUTUBE.types.includes(f.type)) out.push({ level: 'watch', title: 'Save it as JPG or PNG', detail: 'Those are the formats YouTube names for thumbnails.' });
  if (f.bytes !== null && f.bytes > YOUTUBE.maxBytes) out.push({ level: 'watch', title: 'File is too large', detail: `It is ${(f.bytes / 1048576).toFixed(1)} MB. YouTube's limit is 50 MB.` });
  if (f.brightness < 55) out.push({ level: 'watch', title: 'Very dark', detail: 'It may disappear against a dark screen. Our rough measure, not a YouTube rule.' });
  else if (f.brightness > 210) out.push({ level: 'watch', title: 'Very bright', detail: 'It may wash out against a white page. Our rough measure, not a YouTube rule.' });
  if (f.contrast < 35) out.push({ level: 'watch', title: 'Low contrast', detail: 'The tones are close together, so shapes and words are harder to pick out when small. Our rough measure.' });
  else out.push({ level: 'good', title: 'Good spread of light and dark', detail: 'Shapes should stay distinct when small. Our rough measure.' });
  return out;
}

/** Breaks a headline into lines no wider than the space, using the caller's measure of a line's width. A single long word gets its own line. */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > width) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
  }
  return lines;
}
