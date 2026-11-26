import { NextResponse } from 'next/server';

const COINS: { id: string; pair: string }[] = [
  { id: 'bitcoin', pair: 'BTC' },
  { id: 'ethereum', pair: 'ETH' },
  { id: 'solana', pair: 'SOL' },
  { id: 'tether', pair: 'USDT' },
];

const FALLBACK_ITEMS = [
  { pair: 'BTC', price: '68,450', change: '2.4%', pos: true },
  { pair: 'ETH', price: '3,480', change: '1.8%', pos: true },
  { pair: 'SOL', price: '184', change: '4.2%', pos: true },
  { pair: 'USDT', price: '1.00', change: '0.0%', pos: true },
];

export const revalidate = 60;

export async function GET() {
  // Always return fallback immediately when no network — no external calls in dev
  if (process.env.NODE_ENV === 'development') {
    return NextResponse.json({ items: FALLBACK_ITEMS });
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 500);
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${COINS.map((c) => c.id).join(',')}&vs_currencies=usd&include_24hr_change=true`;
    const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    const data = (await res.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
    const items = COINS.flatMap(({ id, pair }) => {
      const row = data[id];
      if (!row || typeof row.usd !== 'number') return [];
      const change = row.usd_24h_change ?? 0;
      return [{
        pair,
        price: row.usd.toLocaleString('en-US', { maximumFractionDigits: row.usd < 10 ? 2 : 0 }),
        change: `${Math.abs(change).toFixed(1)}%`,
        pos: change >= 0,
      }];
    });
    return NextResponse.json({ items: items.length > 0 ? items : FALLBACK_ITEMS });
  } catch {
    return NextResponse.json({ items: FALLBACK_ITEMS });
  }
}
