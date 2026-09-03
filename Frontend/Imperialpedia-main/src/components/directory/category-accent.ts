/**
 * @fileOverview Per-category accent colours.
 *
 * Wayfinding, not decoration: a reader landing on a legal listing and a restaurant listing
 * should feel the difference before reading a word, and a category page should feel like the
 * same place as the listings inside it.
 *
 * Three rules make this safe where per-BUSINESS theming would not be:
 *
 *   1. It is keyed on the ROOT category, so there are fourteen values, not forty thousand.
 *      The directory keeps one identity; only the accent shifts.
 *   2. Every colour is chosen and contrast-checked by us. An arbitrary brand colour pulled
 *      from a third-party site is a contrast lottery we would lose unpredictably.
 *   3. The accent is used sparingly — the kicker, section rules, and the link colour within a
 *      listing. Body text, backgrounds and actions stay on the house palette, so a page never
 *      stops looking like Imperialpedia.
 *
 * Every value below is verified at >= 4.5:1 against the page background (WCAG AA for text) by
 * `npm run check:accents` — see scripts/check-category-accents.mjs. Do not add one by eye.
 */

export interface CategoryAccent {
  /** Foreground use: kicker, links, small labels. AA against the page background. */
  text: string;
  /** Structural rules and left borders. */
  border: string;
  /**
   * Solid fill for the identity bar.
   *
   * Spelled out rather than derived from `border` at runtime: Tailwind generates CSS by
   * scanning source for LITERAL class names, so a class assembled at runtime is never
   * emitted and the element renders with no background at all — silently.
   */
  bar: string;
  /** Very low-alpha wash for a highlighted block. Never behind body text. */
  wash: string;
}

/** The house colour, used when a category has no accent of its own. */
export const DEFAULT_ACCENT: CategoryAccent = {
  text: 'text-primary',
  border: 'border-primary',
  bar: 'bg-primary',
  wash: 'bg-primary/[0.06]',
};

/**
 * Root category slug -> accent.
 *
 * Hues are spaced so neighbouring categories in a mixed results list stay distinguishable,
 * and all sit in the 600-800 range where Tailwind's palette clears AA on white while staying
 * readable on the dark background too.
 */
const ACCENTS: Record<string, CategoryAccent> = {
  restaurants: { text: 'text-red-700', border: 'border-red-700', bar: 'bg-red-700', wash: 'bg-red-700/[0.06]' },
  'retail-shopping': { text: 'text-pink-700', border: 'border-pink-700', bar: 'bg-pink-700', wash: 'bg-pink-700/[0.06]' },
  'health-medical': { text: 'text-teal-700', border: 'border-teal-700', bar: 'bg-teal-700', wash: 'bg-teal-700/[0.06]' },
  'beauty-wellness': { text: 'text-purple-700', border: 'border-purple-700', bar: 'bg-purple-700', wash: 'bg-purple-700/[0.06]' },
  'legal-services': { text: 'text-indigo-800', border: 'border-indigo-800', bar: 'bg-indigo-800', wash: 'bg-indigo-800/[0.06]' },
  'financial-services': { text: 'text-emerald-800', border: 'border-emerald-800', bar: 'bg-emerald-800', wash: 'bg-emerald-800/[0.06]' },
  'professional-services': { text: 'text-slate-700', border: 'border-slate-700', bar: 'bg-slate-700', wash: 'bg-slate-700/[0.06]' },
  'real-estate': { text: 'text-amber-800', border: 'border-amber-800', bar: 'bg-amber-800', wash: 'bg-amber-800/[0.06]' },
  'home-services': { text: 'text-orange-800', border: 'border-orange-800', bar: 'bg-orange-800', wash: 'bg-orange-800/[0.06]' },
  automotive: { text: 'text-sky-800', border: 'border-sky-800', bar: 'bg-sky-800', wash: 'bg-sky-800/[0.06]' },
  'hotels-accommodation': { text: 'text-fuchsia-800', border: 'border-fuchsia-800', bar: 'bg-fuchsia-800', wash: 'bg-fuchsia-800/[0.06]' },
  'education-training': { text: 'text-blue-700', border: 'border-blue-700', bar: 'bg-blue-700', wash: 'bg-blue-700/[0.06]' },
  'events-entertainment': { text: 'text-violet-700', border: 'border-violet-700', bar: 'bg-violet-700', wash: 'bg-violet-700/[0.06]' },
  'transport-logistics': { text: 'text-cyan-800', border: 'border-cyan-800', bar: 'bg-cyan-800', wash: 'bg-cyan-800/[0.06]' },

  // Added with the second Overture mapping pass, which introduced four roots covering 7,007
  // listings that previously had no category at all. Hues were chosen by measuring RGB
  // distance from the fourteen already in use, not by eye — green-800 and yellow-800 were the
  // obvious picks for parks and worship and were both rejected for sitting too close to
  // emerald-800 and amber-800 respectively.
  'parks-recreation': { text: 'text-lime-800', border: 'border-lime-800', bar: 'bg-lime-800', wash: 'bg-lime-800/[0.06]' },
  'community-government': { text: 'text-stone-600', border: 'border-stone-600', bar: 'bg-stone-600', wash: 'bg-stone-600/[0.06]' },
  'arts-culture': { text: 'text-rose-800', border: 'border-rose-800', bar: 'bg-rose-800', wash: 'bg-rose-800/[0.06]' },
  'places-of-worship': { text: 'text-purple-900', border: 'border-purple-900', bar: 'bg-purple-900', wash: 'bg-purple-900/[0.06]' },
};

/**
 * Resolves the accent for a category.
 *
 * `root` is the top of the category path, sent by the API — so "Italian Restaurants" inherits
 * the restaurants accent without the frontend needing to know the taxonomy. Falls back to the
 * category's own slug (a root category is its own root), then to the house colour.
 */
export function accentFor(category?: { slug?: string; root?: string | null } | null): CategoryAccent {
  if (!category) return DEFAULT_ACCENT;
  return ACCENTS[category.root ?? ''] ?? ACCENTS[category.slug ?? ''] ?? DEFAULT_ACCENT;
}

export const ACCENT_ROOTS = Object.keys(ACCENTS);
