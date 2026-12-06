import { en, type Key } from './en';
import { es } from './es';
import { hi } from './hi';
import { id } from './id';
import { pt } from './pt';

export type { Key };
export type Locale = 'en' | 'hi' | 'id' | 'pt' | 'es';

/** `reviewed` stays false until a native speaker has signed the language off (see docs/research-platform/I18N.md). */
export const LOCALES: { code: Locale; label: string; tag: string; reviewed: boolean }[] = [
  { code: 'en', label: 'English', tag: 'en', reviewed: true },
  { code: 'hi', label: 'हिन्दी', tag: 'hi-IN', reviewed: false },
  { code: 'id', label: 'Bahasa Indonesia', tag: 'id-ID', reviewed: false },
  { code: 'pt', label: 'Português (Brasil)', tag: 'pt-BR', reviewed: false },
  { code: 'es', label: 'Español', tag: 'es', reviewed: false },
];

const catalogs: Record<Locale, Partial<Record<Key, string>>> = { en, hi, id, pt, es };

export const isLocale = (v: unknown): v is Locale => LOCALES.some((l) => l.code === v);
/** The language to start in for a browser language such as "pt-BR": one we have, else English. */
export const localeFor = (browser: string): Locale => { const base = browser.toLowerCase().split('-')[0]; return isLocale(base) ? base : 'en'; };
export const tagFor = (l: Locale) => LOCALES.find((x) => x.code === l)?.tag ?? 'en';

/** Looks a key up in the chosen language, falls back to English, and fills {name} placeholders. */
export function translate(locale: Locale, key: Key, vars?: Record<string, string | number>): string {
  const text = catalogs[locale][key] ?? en[key];
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}
