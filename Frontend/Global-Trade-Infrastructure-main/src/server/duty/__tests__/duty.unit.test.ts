/**
 * Duty sources against real responses saved from the official APIs (see __fixtures__),
 * with fetch stubbed so the tests never touch the network.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ukCommodity from '../__fixtures__/uk-commodity-6302210021.json';
import ukHeading from '../__fixtures__/uk-heading-6302.json';
import usRows from '../__fixtures__/us-6302.21.json';
import { ukLeavesFor, ukLineFromCommodity } from '../uk-tariff';
import { parseSpecial, usLinesFromRows, type HtsRow } from '../us-hts';
import { officialDuty } from '..';
import { clearSourceCache } from '../http-cache';
import { stripTags } from '../text';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const doc = ukCommodity as any;

describe('UK tariff (HMRC)', () => {
  it('lists the declarable lines under an HS6 with their full description', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const leaves = ukLeavesFor(ukHeading as any, '630221');
    expect(leaves.map((l) => l.code)).toEqual(['6302210021', '6302210029', '6302210081', '6302210089']);
    expect(leaves[0].description).toBe('Of cotton › Manufactured on handlooms › Hand-printed by the "batik" method');
    expect(leaves[2].description).toBe('Of cotton › Other › Hand-printed by the "batik" method');
  });

  it('reads standard duty and VAT for any origin', () => {
    const line = ukLineFromCommodity(doc, 'US');
    expect(line.standard).toBe('12.00 %');
    expect(line.vat).toBe('20.00 %');
    expect(line.preference).toBeNull();
    expect(line.additional).toEqual([]);
  });

  it('finds a preference given to the country directly or through a group', () => {
    expect(ukLineFromCommodity(doc, 'IN').preference).toEqual({ rate: '0.00 %', scheme: 'India' });
    expect(ukLineFromCommodity(doc, 'AU').preference?.rate).toBe('0.00 %');
    // Indonesia is in DCTS Standard Preferences only.
    expect(ukLineFromCommodity(doc, 'ID').preference).toEqual({
      rate: '9.60 %',
      scheme: 'Developing Countries Trading Scheme (DCTS) - Standard Preferences',
    });
  });

  it('adds extra duties that name the origin', () => {
    expect(ukLineFromCommodity(doc, 'BY').additional).toEqual([{ label: 'Additional duties', rate: '35.00 %' }]);
  });
});

describe('US tariff (USITC HTS)', () => {
  const rows = usRows as unknown as HtsRow[];

  it('splits the special column into rate groups', () => {
    expect(parseSpecial('Free (AU,BH, CL) 5% (JP)')).toEqual([
      { rate: 'Free', codes: ['AU', 'BH', 'CL'] },
      { rate: '5%', codes: ['JP'] },
    ]);
    expect(parseSpecial('')).toEqual([]);
  });

  it('keeps only lines that carry a rate, with their description path', () => {
    const lines = usLinesFromRows(rows, '630221', 'IN');
    expect(lines.map((l) => [l.code, l.standard])).toEqual([
      ['6302.21.30', '11.9%'],
      ['6302.21.50', '20.9%'],
      ['6302.21.70', '2.5%'],
      ['6302.21.90', '6.7%'],
    ]);
    // Unnumbered heading rows tell the two "Napped" lines apart.
    expect(lines[0].description).toBe('Containing any embroidery, lace, braid, edging, trimming, piping or applique work › Napped');
    expect(lines[2].description).toBe('Other › Napped');
    expect(lines.every((l) => l.preference === null && l.vat === null)).toBe(true);
  });

  it('applies a trade-agreement rate only to its partners', () => {
    expect(usLinesFromRows(rows, '630221', 'KR')[0].preference).toEqual({ rate: 'Free', scheme: 'US–Korea FTA (KORUS)' });
    expect(usLinesFromRows(rows, '630221', 'MX')[0].preference).toEqual({ rate: 'Free', scheme: 'USMCA' });
    expect(usLinesFromRows(rows, '630221', 'CN')[0].preference).toBeNull();
  });
});

describe('officialDuty', () => {
  beforeEach(() => clearSourceCache());
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(routes: Record<string, unknown>) {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      const key = Object.keys(routes).find((k) => url.includes(k));
      if (!key) return new Response('{"errors":[{"detail":"not found"}]}', { status: 404 });
      return new Response(JSON.stringify(routes[key]), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    return calls;
  }

  it('reads the UK tariff live and caches it', async () => {
    const calls = stubFetch({ '/headings/6302': ukHeading, '/commodities/': ukCommodity });
    const r = await officialDuty('630221', 'IN', 'GB');
    expect(r?.destination).toBe('GB');
    expect(r?.lines).toHaveLength(4);
    expect(r?.lines[0].preference?.rate).toBe('0.00 %');
    expect(r?.source.licence).toMatch(/Open Government Licence/);
    const n = calls.length;
    await officialDuty('630221', 'IN', 'GB');
    expect(calls.length).toBe(n);
  });

  it('reads the US tariff and always warns about chapter 99 duties', async () => {
    const calls = stubFetch({ 'reststop/exportList': usRows });
    const r = await officialDuty('630221', 'CN', 'US');
    expect(r?.lines[1].standard).toBe('20.9%');
    expect(r?.notes.join(' ')).toMatch(/Section 301/);
    expect(calls[0]).toContain('from=6302.21&to=6303');
  });

  it('returns null for destinations without an official source wired in', async () => {
    const calls = stubFetch({});
    expect(await officialDuty('630221', 'IN', 'AE')).toBeNull();
    expect(calls).toEqual([]);
  });

  it('reports an unreachable source instead of guessing', async () => {
    vi.stubGlobal('fetch', async () => {
      throw Object.assign(new Error('t'), { name: 'TimeoutError' });
    });
    await expect(officialDuty('630221', 'IN', 'GB')).rejects.toThrow(/did not answer \(timed out\)/);
  });
});

describe('stripTags', () => {
  it('leaves plain text with no angle brackets', () => {
    expect(stripTags('Of <i>cotton</i>')).toBe('Of cotton');
    expect(stripTags('<scr<script>ipt>x')).not.toMatch(/[<>]/);
    expect(stripTags(null)).toBe('');
  });
});
