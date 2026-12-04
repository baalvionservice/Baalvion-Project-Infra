/**
 * @file server/one-search/one-search.ts
 * @description One search for a product and a route: the likely HS codes, the trade
 * agreements both countries belong to, the destination's customs authorities and
 * ports, and the restricted-goods check. The counterparty sanctions check runs in
 * trade-service and is called by the page itself.
 *
 * Every section says what it is based on. Sections whose data is not loaded yet
 * (duty and tax rates, per-country document lists) come back as unavailable rather
 * than as a guess.
 */
import { getHs, searchHs, HS_VERSION, type HsMatch } from '@/server/hs/hs-search';
import {
  getCountryDetail,
  getCountryProfile,
  hasPublishedTariffData,
  type AgreementView,
  type AuthorityView,
  type CountrySummary,
} from '@/server/gckb/public-read';
import { tryScreenGoods, type GoodsScreeningResult } from '@/server/rules/goods-screening';
import type { ActorContext } from '@/server/services/rule-service';

export interface OneSearchInput {
  product: string;
  /** A code the user picked from the matches; overrides the top match. */
  hsCode?: string;
  /** ISO alpha-2. */
  origin: string;
  /** ISO alpha-2. */
  destination: string;
}

export interface OneSearchResult {
  product: { query: string; version: string; matches: HsMatch[]; selected: HsMatch | null };
  route: { origin: CountrySummary | null; destination: CountrySummary | null };
  agreements: AgreementView[];
  destination: { authorities: AuthorityView[]; portCount: number };
  /** null when there is no code to check or the rule set is not provisioned. */
  restrictions: GoodsScreeningResult | null;
  restrictionsError: string | null;
  duty: { available: boolean };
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

  const [originDetail, destProfile, tariffs] = await Promise.all([
    getCountryDetail(origin),
    getCountryProfile(destination),
    hasPublishedTariffData(),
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
    duty: { available: tariffs },
    documents: { available: false },
  };
}
