// Currencies money is recorded and paid in, with ISO 4217 decimal places. Amounts arrive as whole
// minor units (cents, paise, whole yen). This is a copy of the server's list in
// Backend/services/ecosystem/brand-connector-service/service/currencies.js; a server test fails if they differ.
// Decimals come from here, never from the browser: browsers show HUF, COP, IDR and PKR without decimals.
export const CURRENCY_DIGITS: Record<string, number> = {
  USD: 2, EUR: 2, GBP: 2, INR: 2, CAD: 2, AUD: 2, NZD: 2, SGD: 2, HKD: 2, AED: 2, SAR: 2, QAR: 2, CHF: 2,
  SEK: 2, NOK: 2, DKK: 2, PLN: 2, CZK: 2, HUF: 2, RON: 2, BRL: 2, MXN: 2, ARS: 2, COP: 2, PEN: 2, PHP: 2,
  IDR: 2, MYR: 2, THB: 2, TWD: 2, CNY: 2, PKR: 2, BDT: 2, LKR: 2, NPR: 2, NGN: 2, GHS: 2, KES: 2, TZS: 2,
  ZAR: 2, EGP: 2, MAD: 2, TRY: 2, UAH: 2, ILS: 2,
  JPY: 0, KRW: 0, VND: 0, CLP: 0, UGX: 0, XOF: 0, XAF: 0, PYG: 0, ISK: 0,
};

export const CURRENCIES = Object.keys(CURRENCY_DIGITS);

export const digitsOf = (currency: string) => CURRENCY_DIGITS[currency] ?? 2;

/** Minor units as a plain number string for spreadsheets: 123450 USD -> "1234.50", 1234 JPY -> "1234". */
export const minorToPlain = (minor: number | string, currency: string) => {
  const digits = digitsOf(currency);
  return (Number(minor) / 10 ** digits).toFixed(digits);
};

/** Minor units written the way the reader expects ("$1,234.50", "¥1,234", "Rp 1.500.000,00"). */
export function formatMinor(minor: number | string, currency: string, options: { compact?: boolean; locale?: string } = {}) {
  const digits = digitsOf(currency);
  const amount = Number(minor) / 10 ** digits;
  try {
    return new Intl.NumberFormat(options.locale, {
      style: 'currency',
      currency,
      ...(options.compact ? { notation: 'compact', maximumFractionDigits: 1 } : { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(digits)}`;
  }
}
