// Whether this person may buy in the marketplace (a paid member, an approved seller with a category, or an admin).
const PROXY_BASE = '/api/commerce-proxy';

export interface BuyerAccessStatus {
  hasAccess: boolean;
  reason: 'paid' | 'seller' | 'admin' | null;
  /** The cheapest membership level. */
  priceUsd: number;
}

export async function getBuyerAccess(): Promise<BuyerAccessStatus> {
  const res = await fetch(`${PROXY_BASE}/buyer-access/me`, { credentials: 'include', cache: 'no-store' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) throw new Error(body.error?.message || `Request failed (${res.status})`);
  return body.data as BuyerAccessStatus;
}
