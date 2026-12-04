'use client';

import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fmtNumber, money, setFormatLocale } from '@/lib/format';
import { LOCALES, isLocale, tagFor, translate, type Key, type Locale } from '@/i18n';

const LOCALE_COOKIE = 'bv_locale';
const CURRENCY_COOKIE = 'bv_currency';

interface Ctx {
  locale: Locale;
  /** The currency the visitor prefers to see prices in. Empty until the browser has been asked. */
  currency: string;
  /** Currencies that are not sold in the visitor's country, as the service reports it. */
  closed: string[];
  t: (key: Key, vars?: Record<string, string | number>) => string;
  setLocale: (l: Locale) => void;
  setCurrency: (c: string) => void;
}

const I18nContext = createContext<Ctx>({ locale: 'en', currency: '', closed: [], t: (k, v) => translate('en', k, v), setLocale: () => {}, setCurrency: () => {} });
export const useI18n = () => useContext(I18nContext);

const readCookie = (name: string) => {
  try { return document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? ''; } catch { return ''; }
};
const writeCookie = (name: string, value: string) => {
  try { document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`; } catch { /* cookies blocked: the choice lasts until the page is closed */ }
};

/** A first guess only: India (by time zone or browser region) or Hindi means rupees, everything else dollars. The visitor can always switch. */
function guessCurrency(locale: Locale): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'INR';
  } catch { /* no time zone available */ }
  if (locale === 'hi' || /-IN$/i.test(navigator.language || '')) return 'INR';
  return 'USD';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');
  const [currency, setCurrencyState] = useState('');
  const [closed, setClosed] = useState<string[]>([]);
  // Changing language remounts the page once, so every number, date and price is drawn again in the new language.
  const [epoch, setEpoch] = useState(0);

  const apply = useCallback((l: Locale, remount: boolean) => {
    setFormatLocale(tagFor(l));
    document.documentElement.lang = l;
    setLocaleState(l);
    if (remount) setEpoch((e) => e + 1);
  }, []);

  useEffect(() => {
    const stored = decodeURIComponent(readCookie(LOCALE_COOKIE));
    const l: Locale = isLocale(stored) ? stored : (navigator.language || '').toLowerCase().startsWith('hi') ? 'hi' : 'en';
    apply(l, l !== 'en');
    const c = decodeURIComponent(readCookie(CURRENCY_COOKIE));
    setCurrencyState(/^[A-Z]{3}$/.test(c) ? c : guessCurrency(l));
  }, [apply]);

  // The service knows the country better than the browser's guess. Without an answer nothing changes.
  useEffect(() => {
    fetch('/api/research/region').then((r) => r.json()).then((body: { data?: { country: string | null; closed: string[] } }) => {
      const found = body.data;
      if (!found?.country) return;
      setClosed(found.closed);
      const chosen = decodeURIComponent(readCookie(CURRENCY_COOKIE));
      if (!/^[A-Z]{3}$/.test(chosen) || found.closed.includes(chosen)) setCurrencyState(found.country === 'IN' ? 'INR' : 'USD');
    }).catch(() => {});
  }, []);

  const setLocale = useCallback((l: Locale) => {
    if (!isLocale(l)) return;
    writeCookie(LOCALE_COOKIE, l);
    apply(l, true);
  }, [apply]);
  const setCurrency = useCallback((c: string) => {
    if (!/^[A-Z]{3}$/.test(c)) return;
    writeCookie(CURRENCY_COOKIE, c);
    setCurrencyState(c);
  }, []);
  const t = useCallback((key: Key, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale]);
  const value = useMemo(() => ({ locale, currency, closed, t, setLocale, setCurrency }), [locale, currency, closed, t, setLocale, setCurrency]);

  return <I18nContext.Provider value={value}><Fragment key={epoch}>{children}</Fragment></I18nContext.Provider>;
}

/** Translated text for server components: <T k="nav.pricing" />. */
export function T({ k, vars }: { k: Key; vars?: Record<string, string | number> }) {
  const { t } = useI18n();
  const shown = vars ? Object.fromEntries(Object.entries(vars).map(([n, v]) => [n, typeof v === 'number' ? fmtNumber(v) : v])) : undefined;
  return <>{t(k, shown)}</>;
}

export function LocaleSwitcher() {
  const { locale, setLocale, t } = useI18n();
  return (
    <label className="lang-switch">
      <span className="sr">{t('lang.label')}</span>
      <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)} aria-label={t('lang.label')}>
        {LOCALES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  );
}

/** Currency choice for the prices a plan really has. Lists only currencies that exist in the catalog; it never offers one we have no price for. */
export function CurrencyPick({ currencies: all }: { currencies: string[] }) {
  const { currency, closed, setCurrency, t } = useI18n();
  const currencies = all.filter((c) => !closed.includes(c));
  if (currencies.length < 2) return null;
  const value = currencies.includes(currency) ? currency : currencies[0];
  return (
    <label className="currency-pick">{t('currency.label')}
      <select value={value} onChange={(e) => setCurrency(e.target.value)} aria-label={t('currency.label')}>
        {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </label>
  );
}

export interface PriceLike { id: number | string; currency: string; amount_minor: number; interval: string }

/** One plan's prices in the visitor's currency. If the plan has none in that currency, the currency it does have is shown, with a plain note. */
export function PriceLines({ prices: all }: { prices: PriceLike[] }) {
  const { currency, closed, t } = useI18n();
  const prices = all.filter((p) => !closed.includes(p.currency));
  if (all.length > 0 && prices.length === 0) return <p className="note">{t('pricing.notInCountry')}</p>;
  if (prices.length === 0) return null;
  const shown = prices.some((p) => p.currency === currency) ? currency : prices[0].currency;
  return (
    <>
      <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0' }}>
        {prices.filter((p) => p.currency === shown).map((p) => <li key={p.id}><b>{money(p.amount_minor, p.currency)}</b> / {t(p.interval === 'year' ? 'pricing.year' : 'pricing.month')}</li>)}
      </ul>
      {currency && shown !== currency && <p className="note">{t('pricing.otherCurrency', { wanted: currency, shown })}</p>}
    </>
  );
}
