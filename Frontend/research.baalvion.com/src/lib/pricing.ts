// Sums for showing real prices. Everything is worked out from the prices staff have set, in one currency at a time: nothing is converted or made up.
export type Interval = 'month' | 'year';
export interface PriceLike { id: number | string; currency: string; amount_minor: number; interval: string }

/** The currency to show a plan in: the visitor's choice if the plan has it, else the first it has. Closed currencies are never shown. */
export function currencyFor(prices: PriceLike[], preferred: string, closed: string[]): string | null {
  const open = prices.filter((p) => !closed.includes(p.currency));
  return open.some((p) => p.currency === preferred) ? preferred : open[0]?.currency ?? null;
}

export const priceFor = (prices: PriceLike[], currency: string, interval: Interval) => prices.find((p) => p.currency === currency && p.interval === interval) ?? null;

/** What paying yearly saves against twelve monthly payments, when the plan has both prices in this currency and yearly really is cheaper. */
export function yearlySaving(prices: PriceLike[], currency: string): { amount: number; percent: number } | null {
  const month = priceFor(prices, currency, 'month');
  const year = priceFor(prices, currency, 'year');
  if (!month || !year) return null;
  const amount = month.amount_minor * 12 - year.amount_minor;
  // The percentage is rounded down, so it never claims more than is saved.
  return amount > 0 ? { amount, percent: Math.floor((amount / (month.amount_minor * 12)) * 100) } : null;
}

/** A yearly price as a monthly figure, rounded up so it never looks cheaper than it is. */
export const perMonth = (yearlyMinor: number) => Math.ceil(yearlyMinor / 12);
