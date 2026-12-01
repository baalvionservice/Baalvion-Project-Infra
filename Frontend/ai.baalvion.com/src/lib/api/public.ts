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

// During a rollout the API (or a cached response) can be a version behind; entries without the
// fields these pages render are skipped rather than crashing the page.
export const getModels = async () => {
  const models = await get<Model[]>('/catalog/models');
  return models ? models.filter((m) => m?.id && m.family && m.provider?.id && Array.isArray(m.params)) : null;
};
export const getBilling = () => get<BillingCatalogue>('/billing/catalogue');
