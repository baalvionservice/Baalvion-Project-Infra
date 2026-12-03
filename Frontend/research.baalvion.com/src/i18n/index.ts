import { en, type Key } from './en';
import { hi } from './hi';

export type { Key };
export type Locale = 'en' | 'hi';

/** `reviewed` stays false until a native speaker has signed the language off (see docs/research-platform/I18N.md). */
export const LOCALES: { code: Locale; label: string; tag: string; reviewed: boolean }[] = [
  { code: 'en', label: 'English', tag: 'en', reviewed: true },
  { code: 'hi', label: 'हिन्दी', tag: 'hi-IN', reviewed: false },
];

const catalogs: Record<Locale, Partial<Record<Key, string>>> = { en, hi };

export const isLocale = (v: unknown): v is Locale => LOCALES.some((l) => l.code === v);
export const tagFor = (l: Locale) => LOCALES.find((x) => x.code === l)?.tag ?? 'en';

/** Looks a key up in the chosen language, falls back to English, and fills {name} placeholders. */
export function translate(locale: Locale, key: Key, vars?: Record<string, string | number>): string {
  const text = catalogs[locale][key] ?? en[key];
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}
