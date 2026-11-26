import type { Candidate, ProvidersDocument } from './providers.ts';

/**
 * Reasons the TGE cannot be declared. An empty list is necessary, not sufficient:
 * it never replaces the founder's explicit approval.
 */
export function tgeBlockers(
  providers: ProvidersDocument,
  enforcementStatus: string,
  metadataFinalized: boolean,
): string[] {
  const blockers: string[] = [];
  const recommended = providers.candidates.filter(
    (c: Candidate) => c.recommendation === 'RECOMMENDED',
  );
  if (recommended.length === 0)
    blockers.push(
      'no vesting provider is RECOMMENDED: Option B (purpose-built, independently audited vesting) is required before production unless a provider passes every gate',
    );
  const selected = (providers.decision as { selectedProvider: string | null }).selectedProvider;
  if (selected === null) blockers.push('no vesting provider selected');
  if (enforcementStatus !== 'closed')
    blockers.push(`allocation vesting enforcement is ${enforcementStatus}, not closed`);
  if (metadataFinalized) blockers.push('metadata cannot be finalized before the TGE rehearsal');
  return blockers;
}
