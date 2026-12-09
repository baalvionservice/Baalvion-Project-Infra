import { formatMoney } from './locale';

export const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900';
/** A section of a signed-in page: a heavy rule and open space, no box. */
export const card = 'border-t-2 border-slate-950 pt-5 text-slate-900';
/** The boxed form on the sign-in screens. */
export const authCard = 'border border-slate-200 bg-white p-6 text-slate-900 md:p-8';
export const action = 'rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white hover:bg-violet-800';

export const apiMessage = (err: unknown) =>
  (err as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message ??
  'Something went wrong. Please try again.';

/** A stored value as it reads on screen: "under_review" becomes "Under review". */
const NAMES: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok' };
export const words = (value: string) => NAMES[value] ?? value.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

/** An amount in minor units, written the way the reader's browser expects ("₹1,234.50", "1.234,50 €"). */
export const money = (minor: string | number, currency: string) => formatMoney(minor, currency);

export function downloadCsv(name: string, lines: (string | number)[][]) {
  // A leading apostrophe stops spreadsheets treating text as a formula.
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  const url = URL.createObjectURL(new Blob([lines.map((line) => line.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}
