import type { Workspace } from './types';

export type Kind = 'clinic' | 'property' | 'general';

/** Which first page and which words an account gets. */
export function kindOf({ industry }: Pick<Workspace, 'industry'>): Kind {
  if (industry === 'dental' || industry === 'healthcare') return 'clinic';
  return industry === 'real_estate' ? 'property' : 'general';
}

export const AWAY: Record<Kind, string> = {
  clinic: 'I’m not free on a day',
  property: 'We can’t take visitors on a day',
  general: 'I’m not free on a day',
};
