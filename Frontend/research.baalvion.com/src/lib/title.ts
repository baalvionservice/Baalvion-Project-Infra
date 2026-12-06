// Plain checks on a video title, worked out in the browser. These are measurements of the words (length, caps, repeats, where the keyword sits),
// not predictions: nothing here says how many people will click. 100 characters is YouTube's own limit; the cut-off lengths are our rough guide.
import type { Finding } from './thumbnail';

export const TITLE = { max: 100, shown: 60 };

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'is', 'it', 'my', 'your', 'you', 'i', 'how', 'why', 'what', 'with', 'this', 'that', 'at', 'by']);
const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}']+/u).filter(Boolean);

export function checkTitle(raw: string, keyword = ''): Finding[] {
  const title = raw.trim().replace(/\s+/g, ' ');
  const out: Finding[] = [];
  if (!title) return out;
  const n = [...title].length;
  const w = words(title);

  if (n > TITLE.max) out.push({ level: 'watch', title: 'Too long for YouTube', detail: `${n} characters. YouTube allows ${TITLE.max}.` });
  else if (n > TITLE.shown) out.push({ level: 'watch', title: 'May be cut off', detail: `${n} characters. In lists and on phones titles are often cut after roughly ${TITLE.shown}, so put the important words first.` });
  else if (n < 15) out.push({ level: 'watch', title: 'Very short', detail: `${n} characters. A few more words usually make clear what the video is about.` });
  else out.push({ level: 'good', title: 'Length is comfortable', detail: `${n} characters, short enough to read in full in most lists.` });

  const k = words(keyword);
  if (k.length) {
    const lower = title.toLowerCase();
    const phrase = k.join(' ');
    const at = lower.indexOf(phrase);
    const have = k.filter((x) => w.includes(x));
    if (at >= 0) out.push(at <= 30 ? { level: 'good', title: 'The keyword is up front', detail: `“${keyword.trim()}” appears near the start, where it is least likely to be cut off.` } : { level: 'info', title: 'The keyword comes late', detail: `“${keyword.trim()}” is there, but after about ${at} characters. Moving it earlier keeps it visible when the title is cut.` });
    else if (have.length) out.push({ level: 'watch', title: 'Only part of the keyword is used', detail: `Found ${have.length} of ${k.length} words from “${keyword.trim()}”, not as one phrase.` });
    else out.push({ level: 'watch', title: 'The keyword is missing', detail: `“${keyword.trim()}” is not in the title, so the title may not match what you are targeting.` });
  }

  const letters = [...title].filter((c) => /\p{L}/u.test(c));
  const upper = letters.filter((c) => c !== c.toLowerCase() && c === c.toUpperCase()).length;
  if (letters.length >= 12 && upper / letters.length > 0.6) out.push({ level: 'watch', title: 'Mostly capital letters', detail: 'All-capitals text is harder to read and can feel like shouting.' });

  if (/[!?]{2,}|!.*!/.test(title)) out.push({ level: 'watch', title: 'Lots of exclamation or question marks', detail: 'One mark is enough. Repeated marks make a title harder to trust.' });

  const seen = new Map<string, number>();
  for (const x of w) if (!STOP.has(x) && x.length > 2) seen.set(x, (seen.get(x) ?? 0) + 1);
  const repeated = [...seen].filter(([, c]) => c > 1).map(([x]) => x);
  if (repeated.length) out.push({ level: 'watch', title: 'Words repeat', detail: `“${repeated.slice(0, 3).join('”, “')}” appears more than once. Use the space for something new.` });

  const avg = w.length ? w.join('').length / w.length : 0;
  if (w.length >= 4 && avg > 7) out.push({ level: 'watch', title: 'Long words', detail: 'The words are long on average, which can slow reading in a small list.' });
  if (w.length > 14) out.push({ level: 'watch', title: 'Many words', detail: `${w.length} words. Shorter titles are quicker to take in.` });

  if (/\d/.test(title)) out.push({ level: 'info', title: 'Has a number', detail: 'A number can make what the video offers concrete. Make sure the video delivers it.' });
  if (/\?/.test(title)) out.push({ level: 'info', title: 'Asks a question', detail: 'A question works when the video answers it clearly and early.' });
  return out;
}
