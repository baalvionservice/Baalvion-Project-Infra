/**
 * @file sanctions-client.ts
 * @description Browser client for the Sanctions Screening page. Screens one name (and an
 * optional country) with trade-service's compliance screening, which holds the imported
 * OFAC, UN and EU lists, and translates its answer into the page's contract:
 *
 *   in : { name: string, country?: string }
 *   out: { status: 'CLEAR'|'POTENTIAL_MATCH'|'CONFIRMED_MATCH', confidence: number,
 *          matches: { name, source, program?, sourceConfidence? }[], sourcesChecked?: string[] }
 *
 * The call goes through the `/trade-bff` proxy with the browser's own session, like every
 * other trade-service call; the tenant comes from that session, never from the page.
 */
import { screeningApi } from '@/api/compliance';

export type SanctionsStatus = 'CLEAR' | 'POTENTIAL_MATCH' | 'CONFIRMED_MATCH';

export interface SanctionsMatch {
  name: string;
  source: string;
  program?: string;
  /** Match score in [0,1] when the list matcher reports one. */
  sourceConfidence?: number;
}

export interface SanctionsScreenResult {
  status: SanctionsStatus;
  confidence: number;
  matches: SanctionsMatch[];
  /** Lists screened against. */
  sourcesChecked?: string[];
}

export interface SanctionsScreenInput {
  name: string;
  country?: string;
}

/** The lists trade-service imports (compliance_sanctioned_parties.list_source). */
export const SANCTIONS_SOURCES = ['OFAC', 'UN', 'EU'];

/** The part of trade-service's screening answer this page reads. */
export interface TradeScreening {
  decision?: 'clear' | 'review' | 'block' | string;
  violations?: Array<{
    check?: string;
    code?: string;
    message?: string;
    subject?: string | null;
    details?: {
      matched?: string;
      list_source?: string;
      program?: string;
      match_score?: number;
      country?: string;
    } | null;
  }> | null;
}

const SANCTIONS_CHECKS = new Set(['sanctioned_party', 'sanctioned_country', 'blacklist']);

/** Translate trade-service's screening answer into the page's result. Pure; unit-tested. */
export function toSanctionsResult(screening: TradeScreening): SanctionsScreenResult {
  const hits = (screening.violations ?? []).filter((v) => v.check && SANCTIONS_CHECKS.has(v.check));

  const matches: SanctionsMatch[] = hits.map((v) => {
    const d = v.details ?? {};
    const score = typeof d.match_score === 'number' ? d.match_score : undefined;
    return {
      name: d.matched ?? d.country ?? v.subject ?? 'Listed entry',
      source: d.list_source ?? (v.check === 'blacklist' ? 'Your company block list' : 'Sanctions list'),
      program: d.program ?? undefined,
      sourceConfidence: score,
    };
  });

  // A name match on the list (or the company's own block list) is confirmed. A country hit
  // alone follows trade-service's decision: a person decides on anything weaker.
  const confirmed = hits.some((v) => v.code === 'SANCTIONED_PARTY_MATCH' || v.check === 'blacklist');
  const status: SanctionsStatus =
    hits.length === 0 ? 'CLEAR' : confirmed || screening.decision === 'block' ? 'CONFIRMED_MATCH' : 'POTENTIAL_MATCH';

  const scores = matches.map((m) => m.sourceConfidence).filter((s): s is number => typeof s === 'number');
  const confidence = status === 'CLEAR' ? 0 : scores.length ? Math.max(...scores) : status === 'CONFIRMED_MATCH' ? 1 : 0.5;

  return { status, confidence, matches, sourcesChecked: SANCTIONS_SOURCES };
}

/**
 * Screen a subject against the sanctions lists. Throws an Error (with a human-readable message)
 * on validation / network / upstream failure so the caller can render an error + retry state.
 */
export async function screenSanctions(input: SanctionsScreenInput): Promise<SanctionsScreenResult> {
  const name = (input.name || '').trim();
  if (!name) {
    throw new Error('Please enter an entity name to screen.');
  }
  const country = input.country?.trim() || undefined;

  let screening: TradeScreening;
  try {
    screening = (await screeningApi.screen({
      parties: [{ name, country, role: 'counterparty' }],
    })) as unknown as TradeScreening;
  } catch (err) {
    const msg = err instanceof Error && err.message ? err.message : '';
    throw new Error(msg ? `Screening failed: ${msg}` : 'Could not reach the screening service. Please retry.');
  }
  if (!screening || typeof screening !== 'object') {
    throw new Error('Malformed screening response.');
  }
  return toSanctionsResult(screening);
}
