import 'server-only';
import type { BillingCatalogue, Model } from '@/lib/types';

const GATEWAY_ORIGIN = process.env.GATEWAY_ORIGIN ?? 'http://localhost:3099';
const BASE = process.env.AI_API_BASE ?? `${GATEWAY_ORIGIN}/api/ai/v1`;

// Public, cacheable reads for marketing pages. A failure renders the page without that
// section rather than failing the whole page.
async function get<T>(path: string, revalidate = 300): Promise<T | null> {
  try {
    const res = await fetch(`${BASE}${path}`, { next: { revalidate }, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.success ? (json.data as T) : null;
  } catch {
    return null;
  }
}

export const getModels = () => get<Model[]>('/catalog/models');
export const getBilling = () => get<BillingCatalogue>('/billing/catalogue');
