/**
 * @file server/duty/us-hts.ts
 * @description US import duty from the USITC Harmonized Tariff Schedule REST API
 * (https://hts.usitc.gov/reststop, public domain, US government work).
 *
 * For an HS6 code: search the schedule, keep the lines under it that carry a rate, show
 * the column 1 "general" rate, and the "special" rate when the origin's US trade
 * agreement is listed for that line. Chapter 99 additional duties (Section 301, 232 and
 * other country-specific measures) are NOT computed: they change often, and the note on
 * every US result says so.
 */
import { getJson } from './http-cache';
import { stripTags } from './text';
import type { DutyLine, DutyResult } from './types';

const BASE = 'https://hts.usitc.gov/reststop';
const SOURCE = 'USITC Harmonized Tariff Schedule';

/** HTS "special" program codes for US free trade agreements, by partner country. */
const FTA_PROGRAMS: Record<string, { codes: string[]; name: string }> = {
  AU: { codes: ['AU'], name: 'US–Australia FTA' },
  BH: { codes: ['BH'], name: 'US–Bahrain FTA' },
  CL: { codes: ['CL'], name: 'US–Chile FTA' },
  CO: { codes: ['CO'], name: 'US–Colombia TPA' },
  IL: { codes: ['IL'], name: 'US–Israel FTA' },
  JO: { codes: ['JO'], name: 'US–Jordan FTA' },
  KR: { codes: ['KR'], name: 'US–Korea FTA (KORUS)' },
  MA: { codes: ['MA'], name: 'US–Morocco FTA' },
  OM: { codes: ['OM'], name: 'US–Oman FTA' },
  PA: { codes: ['PA'], name: 'US–Panama TPA' },
  PE: { codes: ['PE'], name: 'US–Peru TPA' },
  SG: { codes: ['SG'], name: 'US–Singapore FTA' },
  JP: { codes: ['JP'], name: 'US–Japan Trade Agreement' },
  CA: { codes: ['S', 'S+'], name: 'USMCA' },
  MX: { codes: ['S', 'S+'], name: 'USMCA' },
  CR: { codes: ['P', 'P+'], name: 'CAFTA-DR' },
  DO: { codes: ['P', 'P+'], name: 'CAFTA-DR' },
  SV: { codes: ['P', 'P+'], name: 'CAFTA-DR' },
  GT: { codes: ['P', 'P+'], name: 'CAFTA-DR' },
  HN: { codes: ['P', 'P+'], name: 'CAFTA-DR' },
  NI: { codes: ['P', 'P+'], name: 'CAFTA-DR' },
};

export interface HtsRow {
  htsno: string;
  indent: string | number;
  description: string;
  general: string | null;
  special: string | null;
  other: string | null;
  footnotes?: { value?: string }[] | null;
  additionalDuties?: string | null;
}

const clean = (s: unknown) => stripTags(s).replace(/\s+/g, ' ').replace(/:$/, '').trim();

/** Split "Free (AU,BH, CL) 5% (JP)" into [{rate:"Free", codes:[AU,BH,CL]}, {rate:"5%", codes:[JP]}]. */
export function parseSpecial(special: string | null): { rate: string; codes: string[] }[] {
  const out: { rate: string; codes: string[] }[] = [];
  const re = /([^()]+?)\s*\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(special ?? ''))) {
    out.push({
      rate: m[1].trim(),
      codes: m[2]
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
    });
  }
  return out;
}

/**
 * Turn schedule rows (in schedule order, as the export endpoint returns them) into duty
 * lines for one HS6 and origin. Rows without a number are headings such as "Other:" that
 * give the lines below them their meaning, so they are kept for the description. Pure.
 */
export function usLinesFromRows(rows: HtsRow[], hs6: string, origin: string): DutyLine[] {
  const dotted = `${hs6.slice(0, 4)}.${hs6.slice(4, 6)}`;
  const start = rows.findIndex((r) => r.htsno?.startsWith(dotted));
  if (start < 0) return [];
  const under: HtsRow[] = [];
  for (let k = start; k < rows.length; k += 1) {
    const no = rows[k].htsno ?? '';
    if (no && !no.startsWith(dotted)) break;
    under.push(rows[k]);
  }
  const program = FTA_PROGRAMS[origin.toUpperCase()];

  const lines: DutyLine[] = [];
  under.forEach((row, i) => {
    const general = clean(row.general);
    if (!general || !row.htsno) return;

    // Description: this row plus the rows above it, below the HS6 line itself.
    const parts = [clean(row.description)];
    let indent = Number(row.indent);
    for (let j = i - 1; j >= 0; j -= 1) {
      const up = under[j];
      if (up.htsno && up.htsno.replace(/./g, '').length <= 6) break;
      if (Number(up.indent) < indent) {
        parts.unshift(clean(up.description));
        indent = Number(up.indent);
      }
    }

    let preference: DutyLine['preference'] = null;
    if (program) {
      const hit = parseSpecial(row.special).find((g) => g.codes.some((c) => program.codes.includes(c)));
      if (hit) preference = { rate: hit.rate, scheme: program.name };
    }

    const additional = clean(row.additionalDuties)
      ? [{ label: 'Additional duties (HTS)', rate: clean(row.additionalDuties) }]
      : [];

    lines.push({
      code: row.htsno,
      description: parts.filter(Boolean).join(' › '),
      standard: general,
      preference,
      additional,
      vat: null,
    });
  });
  return lines;
}

export async function usDuty(hs6: string, origin: string): Promise<DutyResult> {
  const dotted = `${hs6.slice(0, 4)}.${hs6.slice(4, 6)}`;
  // The export endpoint returns the schedule in order, including the unnumbered heading rows.
  const next = String(Number(hs6.slice(0, 4)) + 1).padStart(4, '0');
  const rows = await getJson<HtsRow[]>(
    SOURCE,
    `${BASE}/exportList?from=${encodeURIComponent(dotted)}&to=${next}&format=JSON&styles=false`,
  );
  const all = usLinesFromRows(Array.isArray(rows) ? rows : [], hs6, origin);
  const lines = all.slice(0, 12);
  return {
    destination: 'US',
    origin: origin.toUpperCase(),
    hs6,
    lines,
    truncated: all.length > lines.length,
    source: {
      name: SOURCE,
      url: `https://hts.usitc.gov/search?query=${encodeURIComponent(dotted)}`,
      licence: 'Public domain (US government work)',
    },
    notes: [
      'Not included: US additional duties in chapter 99 (for example Section 301 on goods from China, Section 232 on steel, aluminium and other products, and other country-specific measures). They can be large; check them before you quote.',
      'A trade-agreement rate applies only to goods that meet that agreement’s rules of origin.',
      'The US charges no import VAT; state sales tax may apply after import.',
    ],
  };
}
