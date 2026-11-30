import type { Model } from './types';

// The same model offered by several providers shares a `family`. Lists that count or showcase
// models use one entry per family, so offering a model twice never reads as two models.
export function families(models: Model[]): { primary: Model; members: Model[] }[] {
  const map = new Map<string, Model[]>();
  for (const m of models) map.set(m.family, [...(map.get(m.family) ?? []), m]);
  return [...map.values()].map((members) => ({ primary: members.find((m) => m.available) ?? members.find((m) => m.id === m.family) ?? members[0]!, members }));
}

/** Where a model is actually used. */
export const studioHref = (m: Pick<Model, 'id' | 'category'>) => (m.category === 'text' ? '/dashboard/write' : `/create/${m.category}?model=${m.id}`);

export const PRICE_BASIS: Record<Model['priceBasis'], string> = {
  live_api: 'Verified from the provider’s pricing API',
  listed: 'Estimate from the provider’s listed price',
  published_example: 'Estimate from the provider’s published example runs',
  none: 'Not priced',
};
