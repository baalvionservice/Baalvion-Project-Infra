/**
 * @file server/company/gleif.ts
 * @description Company check against the Global LEI Index (GLEIF, https://api.gleif.org,
 * free, CC0). Finds legal entities by name, then reads their records: legal name, country,
 * city, local registration number, and whether the entity and its LEI are active.
 *
 * Coverage: about 2.5 million entities hold an LEI, mostly companies that trade, borrow or
 * are regulated. Many small firms have none, so "not found" is not a warning sign.
 */
import { getJson, SourceNotFoundError } from '@/server/duty/http-cache';

const BASE = 'https://api.gleif.org/api/v1';
const SOURCE = 'GLEIF Global LEI Index';

export interface LeiEntity {
  lei: string;
  name: string;
  country: string | null;
  city: string | null;
  /** The entity's number in its local company register, when GLEIF has it. */
  registeredAs: string | null;
  /** ACTIVE or INACTIVE: whether the legal entity itself still exists. */
  entityStatus: string;
  /** ISSUED, LAPSED, RETIRED...: whether the LEI is kept up to date. */
  leiStatus: string;
  nextRenewal: string | null;
  /** True when the legal name equals the searched name, ignoring case, punctuation and legal form. */
  exactName: boolean;
  url: string;
}

export interface CompanyCheck {
  query: string;
  matches: LeiEntity[];
  source: { name: string; url: string; licence: string };
}

interface Completion {
  relationships?: { 'lei-records'?: { data?: { id?: string } } };
}
interface LeiRecord {
  attributes: {
    lei: string;
    entity: {
      legalName: { name: string };
      legalAddress: { country?: string; city?: string };
      registeredAs?: string | null;
      status: string;
    };
    registration: { status: string; nextRenewalDate?: string | null };
  };
}

const LEGAL_FORMS =
  /\b(private|pvt|limited|ltd|llc|l\.l\.c|inc|incorporated|corp|corporation|co|company|plc|gmbh|ag|sa|sas|srl|bv|nv|pte|pty|fze|fzco|fzc|llp|lp|kg|oy|ab|as|spa)\b/g;

/** Name used for "same name" comparison: lower case, no punctuation, no legal-form words. */
export function comparableName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.,'"()&/-]/g, ' ')
    .replace(LEGAL_FORMS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Rank records for a searched name and optional country. Pure; unit-tested. */
export function rankEntities(records: LeiRecord[], query: string, country?: string | null): LeiEntity[] {
  const want = comparableName(query);
  const c = country?.toUpperCase() || null;
  const entities = records.map((r): LeiEntity => {
    const a = r.attributes;
    return {
      lei: a.lei,
      name: a.entity.legalName.name,
      country: a.entity.legalAddress.country ?? null,
      city: a.entity.legalAddress.city ?? null,
      registeredAs: a.entity.registeredAs ?? null,
      entityStatus: a.entity.status,
      leiStatus: a.registration.status,
      nextRenewal: a.registration.nextRenewalDate ?? null,
      exactName: comparableName(a.entity.legalName.name) === want,
      url: `https://search.gleif.org/#/record/${a.lei}`,
    };
  });
  const score = (e: LeiEntity) =>
    (e.exactName ? 4 : 0) + (c && e.country === c ? 2 : 0) + (e.entityStatus === 'ACTIVE' ? 1 : 0);
  return entities.sort((a, b) => score(b) - score(a));
}

export async function checkCompany(name: string, country?: string | null, limit = 5): Promise<CompanyCheck> {
  const q = name.trim();
  const source = { name: SOURCE, url: `https://search.gleif.org/#/search/simpleSearch=${encodeURIComponent(q)}`, licence: 'CC0 1.0' };
  const completions = await getJson<{ data?: Completion[] }>(
    SOURCE,
    `${BASE}/fuzzycompletions?field=entity.legalName&q=${encodeURIComponent(q)}`,
  );
  const ids = [...new Set((completions.data ?? []).map((c) => c.relationships?.['lei-records']?.data?.id).filter((x): x is string => !!x))].slice(0, 10);
  if (ids.length === 0) return { query: q, matches: [], source };

  let records: LeiRecord[] = [];
  try {
    const res = await getJson<{ data?: LeiRecord[] }>(
      SOURCE,
      `${BASE}/lei-records?filter[lei]=${ids.join(',')}&page[size]=${ids.length}`,
    );
    records = res.data ?? [];
  } catch (err) {
    if (!(err instanceof SourceNotFoundError)) throw err;
  }
  return { query: q, matches: rankEntities(records, q, country).slice(0, limit), source };
}
