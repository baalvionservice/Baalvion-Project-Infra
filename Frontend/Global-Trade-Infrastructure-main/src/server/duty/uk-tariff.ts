/**
 * @file server/duty/uk-tariff.ts
 * @description UK import duty and VAT from HMRC's Online Trade Tariff API
 * (https://www.trade-tariff.service.gov.uk/api/v2, Open Government Licence v3.0).
 *
 * For an HS6 code: read the heading, take the declarable 10-digit commodities under the
 * HS6, and for each read its measures: the third-country duty (type 103 for all
 * countries, "1011"), the best tariff preference the origin belongs to (142/143,
 * directly or through a group such as DCTS), additional or anti-dumping duties that name
 * the origin, and VAT (305).
 */
import { getJson } from './http-cache';
import { stripTags } from './text';
import type { DutyLine, DutyResult } from './types';

const BASE = 'https://www.trade-tariff.service.gov.uk/api/v2';
const SOURCE = 'HMRC UK Trade Tariff';
const ALL_COUNTRIES = '1011';
const MAX_LINES = 6;

const THIRD_COUNTRY = new Set(['103', '105']);
const PREFERENCE = new Set(['142', '143', '145', '146']);
const VAT = '305';
/** Duties that add to the standard rate when they name the origin. */
const ADDITIONAL = new Set(['551', '552', '553', '554', '555', '561', '562', '564', '565', '566', '570', '695', '696']);

interface JsonApiRef {
  id: string;
  type: string;
}
interface JsonApiItem {
  id: string;
  type: string;
  attributes: Record<string, unknown>;
  relationships?: Record<string, { data: JsonApiRef | JsonApiRef[] | null }>;
}
interface JsonApiDoc {
  data: JsonApiItem;
  included?: JsonApiItem[];
}

const plain = (html: unknown) =>
  stripTags(html)
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function ref(item: JsonApiItem, rel: string): string | null {
  const d = item.relationships?.[rel]?.data;
  return d && !Array.isArray(d) ? d.id : null;
}

function refs(item: JsonApiItem, rel: string): string[] {
  const d = item.relationships?.[rel]?.data;
  return Array.isArray(d) ? d.map((x) => x.id) : [];
}

/** Parse a "12.00 %" style rate to a number for comparison; non-percent rates sort last. */
function percent(rate: string): number {
  const m = /^(\d+(?:\.\d+)?)\s*%$/.exec(rate.trim());
  return m ? Number(m[1]) : Number.POSITIVE_INFINITY;
}

/** Translate one commodity document into a duty line for the given origin. Pure; unit-tested. */
export function ukLineFromCommodity(doc: JsonApiDoc, origin: string): DutyLine {
  const inc = doc.included ?? [];
  const byKey = new Map(inc.map((x) => [`${x.type}:${x.id}`, x]));
  const geo = (id: string) => byKey.get(`geographical_area:${id}`);
  const covers = (geoId: string | null): boolean => {
    if (!geoId) return false;
    if (geoId === origin) return true;
    return refs(geo(geoId) ?? ({} as JsonApiItem), 'children_geographical_areas').includes(origin);
  };
  const rateOf = (m: JsonApiItem): string => {
    const de = ref(m, 'duty_expression');
    const expr = de ? byKey.get(`duty_expression:${de}`) : undefined;
    return plain(expr?.attributes.base ?? expr?.attributes.formatted_base ?? '');
  };
  const typeOf = (m: JsonApiItem) => {
    const id = ref(m, 'measure_type') ?? '';
    return { id, label: plain(byKey.get(`measure_type:${id}`)?.attributes.description ?? id) };
  };

  const measures = inc.filter((x) => x.type === 'measure' && x.attributes.import === true);

  let standard: string | null = null;
  let vat: string | null = null;
  const prefs: { rate: string; scheme: string }[] = [];
  const additional: { label: string; rate: string }[] = [];

  for (const m of measures) {
    const t = typeOf(m);
    const g = ref(m, 'geographical_area');
    const rate = rateOf(m);
    if (!rate) continue;
    if (THIRD_COUNTRY.has(t.id) && g === ALL_COUNTRIES && standard === null) standard = rate;
    else if (t.id === VAT && vat === null) vat = rate;
    else if (PREFERENCE.has(t.id) && covers(g)) {
      const scheme =
        g === origin
          ? plain(geo(g)?.attributes.description ?? origin)
          : plain(geo(g ?? '')?.attributes.description ?? g);
      prefs.push({
        rate,
        scheme: `${scheme}${t.id === '143' || t.id === '146' ? ' (within a tariff quota)' : ''}`,
      });
    } else if (ADDITIONAL.has(t.id) && covers(g)) {
      additional.push({ label: t.label, rate });
    }
  }

  prefs.sort((a, b) => percent(a.rate) - percent(b.rate));
  const best = prefs[0] ?? null;
  const preference = best && (standard === null || percent(best.rate) < percent(standard)) ? best : null;

  const a = doc.data.attributes;
  return {
    code: String(a.goods_nomenclature_item_id ?? doc.data.id),
    description: plain(a.description_plain ?? a.description ?? ''),
    standard,
    preference,
    additional,
    vat,
  };
}

/** The declarable 10-digit commodities under an HS6 in a heading document. Pure; unit-tested. */
export function ukLeavesFor(heading: JsonApiDoc, hs6: string): { code: string; description: string }[] {
  const commodities = (heading.included ?? []).filter((x) => x.type === 'commodity');
  const bySid = new Map(commodities.map((x) => [String(x.attributes.goods_nomenclature_sid ?? x.id), x]));
  const text = (x: JsonApiItem) => plain(x.attributes.description_plain ?? x.attributes.description ?? '');

  // A leaf's own text can be just "Other"; the lines above it (below the HS6 itself, which
  // the user already sees) say what it is "other" than. Join them into one description.
  const path = (leaf: JsonApiItem): string => {
    const parts = [text(leaf)];
    let parentSid = leaf.attributes.parent_sid;
    for (let guard = 0; parentSid != null && guard < 10; guard += 1) {
      const parent = bySid.get(String(parentSid));
      if (!parent || Number(parent.attributes.number_indents ?? 0) <= 1) break;
      parts.unshift(text(parent));
      parentSid = parent.attributes.parent_sid;
    }
    return parts.filter(Boolean).join(' › ');
  };

  const seen = new Set<string>();
  const out: { code: string; description: string }[] = [];
  for (const x of commodities) {
    if (x.attributes.leaf !== true) continue;
    const code = String(x.attributes.goods_nomenclature_item_id ?? '');
    if (!code.startsWith(hs6) || seen.has(code)) continue;
    seen.add(code);
    out.push({ code, description: path(x) });
  }
  return out;
}

export async function ukDuty(hs6: string, origin: string): Promise<DutyResult> {
  const heading = await getJson<JsonApiDoc>(SOURCE, `${BASE}/headings/${hs6.slice(0, 4)}`);
  const leaves = ukLeavesFor(heading, hs6);
  const picked = leaves.slice(0, MAX_LINES);
  const lines = await Promise.all(
    picked.map(async (leaf) => {
      const doc = await getJson<JsonApiDoc>(SOURCE, `${BASE}/commodities/${leaf.code}`);
      const line = ukLineFromCommodity(doc, origin.toUpperCase());
      // The commodity's own description can be just "Other"; keep the heading's fuller one.
      return { ...line, description: leaf.description || line.description };
    }),
  );
  return {
    destination: 'GB',
    origin: origin.toUpperCase(),
    hs6,
    lines,
    truncated: leaves.length > picked.length,
    source: {
      name: SOURCE,
      url: `https://www.trade-tariff.service.gov.uk/headings/${hs6.slice(0, 4)}`,
      licence: 'Open Government Licence v3.0',
    },
    notes: [
      'A preference applies only with valid proof of origin for that scheme.',
      'Import VAT is charged on the customs value plus duty.',
    ],
  };
}
