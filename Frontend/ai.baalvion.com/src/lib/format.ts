// Money arrives in integer minor units; format with string arithmetic so no float touches it.
export function money(minor: number, currency = 'INR') {
  const exp = currency === 'JPY' ? 0 : 2;
  const sign = minor < 0 ? '-' : '';
  const digits = String(Math.abs(Math.trunc(minor))).padStart(exp + 1, '0');
  const whole = exp ? digits.slice(0, -exp) : digits;
  const frac = exp ? digits.slice(-exp) : '';
  const grouped = currency === 'INR'
    ? whole.replace(/(\d)(?=(\d\d)+\d$)/g, '$1,')
    : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : `${currency} `;
  return `${sign}${symbol}${grouped}${frac && frac !== '00' ? `.${frac}` : ''}`;
}

export const credits = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'credit' : 'credits'}`;

export function relativeTime(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const date = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export const unitLabel: Record<string, string> = { image: 'per image', megapixel: 'per megapixel', second: 'per second', kchar: 'per 1,000 characters', request: 'per generation', text: 'at most, per request' };
