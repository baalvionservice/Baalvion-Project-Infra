// Countries, time zones, languages and money for creators in every country. Names come from the
// browser's own Intl data, so each creator reads them in their own language.

// ISO 3166-1 alpha-2, the same list the server accepts (service/regions.js).
const COUNTRY_CODES = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT ' +
  'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG ' +
  'UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ');

/** Languages creators most often make videos in, each named in its own language. Any other tag the server accepts still works. */
export const LANGUAGES = [
  'en', 'hi', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'or', 'ur', 'es', 'pt-BR', 'pt', 'fr', 'de', 'it', 'nl', 'pl', 'tr',
  'ru', 'uk', 'ar', 'fa', 'he', 'id', 'ms', 'fil', 'th', 'vi', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'sw', 'yo', 'ha', 'am',
];

/** Currencies we can record earnings and pay out in today (the server's list). */
export const PAYOUT_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];

const displayNames = (type: 'region' | 'language' | 'currency', locale?: string) => {
  try {
    return new Intl.DisplayNames(locale ? [locale] : undefined, { type });
  } catch {
    return null;
  }
};

/** [code, name] for every country, sorted by name in the reader's language. */
export function countryOptions(locale?: string): [string, string][] {
  const names = displayNames('region', locale);
  return COUNTRY_CODES.map((code): [string, string] => [code, names?.of(code) ?? code]).sort((a, b) => a[1].localeCompare(b[1], locale));
}

export function countryName(code: string | null | undefined, locale?: string) {
  if (!code) return '';
  return displayNames('region', locale)?.of(code) ?? code;
}

/** A language's own name ("हिन्दी", "Português (Brasil)"), with the reader's name for it after when they differ. */
export function languageLabel(tag: string, locale?: string) {
  const own = displayNames('language', tag)?.of(tag) ?? tag;
  const theirs = displayNames('language', locale)?.of(tag) ?? tag;
  return own === theirs ? own : `${own} · ${theirs}`;
}

export function currencyLabel(code: string, locale?: string) {
  return `${code} · ${displayNames('currency', locale)?.of(code) ?? code}`;
}

/** Every IANA time zone the browser knows, falling back to the reader's own zone. */
export function timeZones(): string[] {
  const own = guessTimeZone();
  try {
    const all = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
    return all.includes(own) ? all : [own, ...all];
  } catch {
    return [own];
  }
}

export const guessTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

/** The browser's language, matched to one we list when possible ("pt-BR" stays, "en-IN" becomes "en"). */
export function guessLanguage() {
  const wanted = typeof navigator === 'undefined' ? 'en' : navigator.language || 'en';
  if (LANGUAGES.includes(wanted)) return wanted;
  const base = wanted.split('-')[0];
  return LANGUAGES.includes(base) ? base : 'en';
}

/** "1234.5 USD" written the way the reader expects: "$1,234.50", "₹1,234.50", "1.234,50 €". */
export function formatMoney(minor: number | string, currency: string, locale?: string) {
  const amount = Number(minor) / 100;
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** A moment shown in the creator's own time zone, with the zone named so nobody guesses. */
export function formatWhen(value: string | Date | null | undefined, timeZone?: string | null, locale?: string) {
  if (!value) return '';
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: timeZone || undefined, timeZoneName: 'short' }).format(new Date(value));
  } catch {
    return new Date(value).toISOString();
  }
}
