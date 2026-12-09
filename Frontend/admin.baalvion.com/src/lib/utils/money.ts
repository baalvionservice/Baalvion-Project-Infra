import type { MoneyJSON } from '@/lib/api/payment-records';

/**
 * Format an integer minor-unit amount without going through a float.
 *
 * `Number(amount) / 10 ** exponent` is the exact conversion this whole platform removed from
 * the backend; reintroducing it in the UI would put the drift back at the last hop.
 */
export function formatMinor({ amount, currency, exponent }: MoneyJSON): string {
  const negative = amount.startsWith('-');
  const digits = (negative ? amount.slice(1) : amount).padStart(exponent + 1, '0');
  const whole = digits.slice(0, digits.length - exponent) || '0';
  const fraction = exponent > 0 ? `.${digits.slice(digits.length - exponent)}` : '';
  const grouped = currency === 'INR'
    ? (whole.length > 3
        ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`
        : whole)
    : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${currency} ${grouped}${fraction}`;
}
