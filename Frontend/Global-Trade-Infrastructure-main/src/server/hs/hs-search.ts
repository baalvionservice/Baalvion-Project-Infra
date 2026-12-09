/**
 * @file server/hs/hs-search.ts
 * @description Keyword and code search over the full Harmonized System (HS 2022):
 * 97 chapters, 1,229 headings and 5,613 six-digit subheadings. The six-digit level is
 * the same in every country, so results apply to any trade route. Data comes from
 * src/content/hs/hs2022.json (UN Comtrade, ODC-PDDL), built by scripts/build-hs-data.cjs.
 *
 * This is a word match, not a ruling: the caller must present results as suggestions
 * to confirm before filing.
 */
import hs from '@/content/hs/hs2022.json';

export interface HsMatch {
  /** Six-digit subheading, e.g. "630221". */
  code: string;
  /** Display form, e.g. "6302.21". */
  display: string;
  description: string;
  heading: { code: string; description: string };
  chapter: { code: string; description: string };
  /** Share of the query's words found for this code, 0 to 1. */
  coverage: number;
}

export const HS_VERSION: string = hs.version;

const STOP = new Set([
  'a', 'an', 'and', 'or', 'of', 'the', 'for', 'with', 'without', 'in', 'on', 'to', 'by',
  'from', 'as', 'its', 'their', 'not', 'other', 'than', 'whether', 'nes', 'etc', 'made',
  'kind', 'kinds', 'type', 'types', 'used', 'use', 'pcs', 'piece', 'pieces', 'set', 'sets',
]);

/** Crude English stemmer: enough to make "shoes" find "shoe" and "boxes" find "box". */
export function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/**
 * Everyday words mapped to the words the HS text uses (keys and values are stemmed).
 * A query word matches when it or any of its alternatives appears.
 */
const ALSO: Record<string, string[]> = {
  phone: ['telephone', 'smartphone'],
  mobile: ['cellular', 'smartphone', 'wireles'],
  cellphone: ['telephone', 'cellular', 'smartphone'],
  smartphone: ['telephone', 'cellular'],
  solar: ['photovoltaic'],
  panel: ['module', 'photovoltaic'],
  shoe: ['footwear'],
  sneaker: ['footwear'],
  boot: ['footwear'],
  sandal: ['footwear'],
  medicine: ['medicament'],
  drug: ['medicament'],
  tablet: ['medicament', 'dose'],
  pill: ['medicament', 'dose'],
  laptop: ['automatic', 'processing', 'portable'],
  computer: ['automatic', 'processing'],
  car: ['motor', 'vehicle'],
  truck: ['lorry', 'vehicle'],
  battery: ['accumulator', 'cell'],
  tire: ['tyre'],
  jewelry: ['jewellery'],
  clothe: ['apparel', 'garment'],
  clothing: ['apparel', 'garment'],
  garment: ['apparel'],
  bean: ['coffee', 'leguminou'],
  basmati: ['rice'],
  prawn: ['shrimp'],
  shrimp: ['prawn'],
  sofa: ['seat'],
  chair: ['seat'],
  tv: ['television'],
  fridge: ['refrigerator'],
  ac: ['air', 'conditioning'],
  handbag: ['handbag', 'bag'],
  perfume: ['perfume', 'toilet'],
  spice: ['spice', 'pepper'],
};

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem);
}

interface Entry {
  match: Omit<HsMatch, 'coverage'>;
  own: Set<string>;
  heading: Set<string>;
  chapter: Set<string>;
}

let index: Entry[] | null = null;

function buildIndex(): Entry[] {
  const headings = new Map(hs.headings.map(([c, d]) => [c, d] as const));
  const chapters = new Map(hs.chapters.map(([c, d]) => [c, d] as const));
  return hs.subheadings.map(([code, description]) => {
    const headingText = headings.get(code.slice(0, 4)) ?? '';
    const chapterText = chapters.get(code.slice(0, 2)) ?? '';
    return {
      match: {
        code,
        display: `${code.slice(0, 4)}.${code.slice(4)}`,
        description,
        heading: { code: code.slice(0, 4), description: headingText },
        chapter: { code: code.slice(0, 2), description: chapterText },
      },
      own: new Set(tokens(description)),
      heading: new Set(tokens(headingText)),
      chapter: new Set(tokens(chapterText)),
    };
  });
}

function entries(): Entry[] {
  index ??= buildIndex();
  return index;
}

/** How well one query word matches a set of words: exact 1, word starting with it 0.7. */
function wordScore(token: string, words: Set<string>): number {
  if (words.has(token)) return 1;
  if (token.length >= 4) {
    for (const w of words) if (w.startsWith(token)) return 0.7;
  }
  return 0;
}

/**
 * Search the HS nomenclature.
 * - Digits (dots and spaces allowed): subheadings whose code starts with them.
 * - Words: subheadings ranked by how many query words appear in the subheading, its
 *   heading or its chapter (in that order of weight). At least half the words must match.
 */
export function searchHs(query: string, limit = 8): HsMatch[] {
  const q = query.trim();
  if (!q) return [];

  const digits = q.replace(/[\s.]/g, '');
  if (/^\d{2,10}$/.test(digits)) {
    const prefix = digits.slice(0, 6);
    return entries()
      .filter((e) => e.match.code.startsWith(prefix))
      .slice(0, limit)
      .map((e) => ({ ...e.match, coverage: 1 }));
  }

  const words = [...new Set(tokens(q))];
  if (words.length === 0) return [];
  const needed = Math.ceil(words.length / 2);

  const scored: { entry: Entry; coverage: number; score: number }[] = [];
  for (const entry of entries()) {
    let matched = 0;
    let score = 0;
    for (const w of words) {
      let best = 0;
      for (const alt of [w, ...(ALSO[w] ?? [])]) {
        // An alternative counts slightly less than the user's own word.
        const weight = alt === w ? 1 : 0.9;
        const own = wordScore(alt, entry.own);
        const head = wordScore(alt, entry.heading);
        const chap = wordScore(alt, entry.chapter);
        best = Math.max(best, weight * Math.max(own * 3, head * 2, chap));
      }
      if (best > 0) {
        matched += 1;
        score += best;
      }
    }
    if (matched >= needed) scored.push({ entry, coverage: matched / words.length, score });
  }

  scored.sort(
    (a, b) =>
      b.coverage - a.coverage ||
      b.score - a.score ||
      a.entry.match.description.length - b.entry.match.description.length ||
      a.entry.match.code.localeCompare(b.entry.match.code),
  );
  return scored.slice(0, limit).map(({ entry, coverage }) => ({ ...entry.match, coverage }));
}

/** One subheading by its six-digit code, or null. */
export function getHs(code: string): HsMatch | null {
  const c = code.replace(/[\s.]/g, '').slice(0, 6);
  const e = entries().find((x) => x.match.code === c);
  return e ? { ...e.match, coverage: 1 } : null;
}
