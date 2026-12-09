// The language tag used for numbers, money and dates. The browser sets it from the visitor's language choice (see components/I18n.tsx); on the server it stays English.
let loc = 'en';
export const setFormatLocale = (tag: string) => { loc = tag; };
export const fmtNumber = (n: number, options?: Intl.NumberFormatOptions) => new Intl.NumberFormat(loc, options).format(n);
export const fmtDate = (d: string | number | Date, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) => new Intl.DateTimeFormat(loc, options).format(new Date(d));

export const short = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n);

export const hourText = (h: number) => `${String(h).padStart(2, '0')}:00`;

export const ageText = (minutes: number) =>
  minutes < 2 ? 'just now' : minutes < 90 ? `${minutes} minutes ago` : minutes < 36 * 60 ? `${Math.round(minutes / 60)} hours ago` : `${Math.round(minutes / 1440)} days ago`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString(loc)} ${n === 1 ? one : many}`;

/** Whole minor units (cents, paise) to a currency string, using each currency's own number of decimals. */
export const money = (minor: number | null | undefined, currency: string) => {
  if (minor === null || minor === undefined) return 'not set';
  const fmt = new Intl.NumberFormat(loc, { style: 'currency', currency });
  return fmt.format(minor / 10 ** (fmt.resolvedOptions().maximumFractionDigits ?? 2));
};
