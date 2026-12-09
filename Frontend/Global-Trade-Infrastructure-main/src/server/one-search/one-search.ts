/**
 * @file server/one-search/one-search.ts
 * @description One search for a product and a route: the likely HS codes, the trade
 * agreements both countries belong to, the destination's customs authorities and
 * ports, and the restricted-goods check. The counterparty sanctions check runs in
 * trade-service and is called by the page itself.
 *
 * Duty and import tax are read live from the destination's official tariff where one is
 * wired in (United Kingdom, United States); a named party is looked up in the GLEIF LEI
 * register. Every section says what it is based on. Sections without a source yet
 * (duty elsewhere, per-country document lists) come back as unavailable, never a guess.
 */
import { getHs, searchHs, HS_VERSION, type HsMatch } from '@/server/hs/hs-search';
import {
  getCountryDetail,
  getCountryProfile,
  type AgreementView,
  type AuthorityView,
  type CountrySummary,
} from '@/server/gckb/public-read';
import { tryScreenGoods, type GoodsScreeningResult } from '@/server/rules/goods-screening';
import type { ActorContext } from '@/server/services/rule-service';
import { officialDuty, isDutyDestination, type DutyResult } from '@/server/duty';
import { checkCompany, type CompanyCheck } from '@/server/company/gleif';

export interface OneSearchInput {
  product: string;
  /** A code the user picked from the matches; overrides the top match. */
  hsCode?: string;
  /** ISO alpha-2. */
  origin: string;
  /** ISO alpha-2. */
  destination: string;
  /** Buyer or supplier name, for the company-register check. */
  party?: string;
  /** ISO alpha-2 of the party, to rank register matches. */
  partyCountry?: string;
}

export interface OneSearchResult {
  product: { query: string; version: string; matches: HsMatch[]; selected: HsMatch | null };
  route: { origin: CountrySummary | null; destination: CountrySummary | null };
  agreements: AgreementView[];
  destination: { authorities: AuthorityView[]; portCount: number };
  /** null when there is no code to check or the rule set is not provisioned. */
  restrictions: GoodsScreeningResult | null;
  restrictionsError: string | null;
  /** available: we read this destination's official tariff (UK, US). */
  duty: { available: boolean; result: DutyResult | null; error: string | null };
  /** null when no party name was given. */
  company: { result: CompanyCheck | null; error: string | null } | null;
  documents: { available: false };
}

function summary(c: CountrySummary | null | undefined): CountrySummary | null {
  if (!c) return null;
  const { code, name, alpha3, flagEmoji, region, currencyCodes } = c;
  return { code, name, alpha3, flagEmoji, region, currencyCodes };
}

/** Agreements that list both countries as members (by alpha-2 or alpha-3 code). */
export function sharedAgreements(
  agreements: AgreementView[],
  a: Pick<CountrySummary, 'code' | 'alpha3'>,
  b: Pick<CountrySummary, 'code' | 'alpha3'>,
): AgreementView[] {
  const codes = (c: Pick<CountrySummary, 'code' | 'alpha3'>) =>
    new Set([c.code, c.alpha3].filter(Boolean).map((x) => String(x).toUpperCase()));
  const ca = codes(a);
  const cb = codes(b);
  return agreements.filter((agr) => {
    const members = agr.memberCountryCodes.map((m) => m.toUpperCase());
    return members.some((m) => ca.has(m)) && members.some((m) => cb.has(m));
  });
}

export async function oneSearch(ctx: ActorContext, input: OneSearchInput): Promise<OneSearchResult> {
  const origin = input.origin.toUpperCase();
  const destination = input.destination.toUpperCase();

  const matches = searchHs(input.product, 6);
  const picked = input.hsCode ? getHs(input.hsCode) : null;
  const selected = picked ?? matches[0] ?? null;

  const party = input.party?.trim() || '';
  const settle = async <T>(p: Promise<T>): Promise<{ result: T | null; error: string | null }> => {
    try {
      return { result: await p, error: null };
    } catch (err) {
      return { result: null, error: err instanceof Error ? err.message : 'The source did not answer.' };
    }
  };

  const [originDetail, destProfile, duty, company] = await Promise.all([
    getCountryDetail(origin),
    getCountryProfile(destination),
    selected && isDutyDestination(destination)
      ? settle(officialDuty(selected.code, origin, destination))
      : Promise.resolve({ result: null, error: null }),
    party ? settle(checkCompany(party, input.partyCountry || null)) : Promise.resolve(null),
  ]);

  const agreements =
    originDetail && destProfile ? sharedAgreements(destProfile.agreements, originDetail, destProfile.country) : [];

  let restrictions: GoodsScreeningResult | null = null;
  let restrictionsError: string | null = null;
  if (selected) {
    try {
      restrictions = await tryScreenGoods(ctx, {
        hsCode: selected.code,
        originCountry: origin,
        destinationCountry: destination,
        direction: 'BOTH',
      });
    } catch {
      restrictionsError = 'The restricted-goods check could not run. Try again in a minute.';
    }
  }

  return {
    product: { query: input.product, version: HS_VERSION, matches, selected },
    route: { origin: summary(originDetail), destination: summary(destProfile?.country) },
    agreements,
    destination: {
      authorities: destProfile?.authorities ?? [],
      portCount: destProfile?.ports.length ?? 0,
    },
    restrictions,
    restrictionsError,
    duty: { available: isDutyDestination(destination), result: duty.result, error: duty.error },
    company,
    documents: { available: false },
  };
}
