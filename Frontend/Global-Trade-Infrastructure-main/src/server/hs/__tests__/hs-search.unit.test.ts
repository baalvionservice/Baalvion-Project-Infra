import { describe, expect, it } from 'vitest';
import { getHs, searchHs, stem, tokens, HS_VERSION } from '../hs-search';
import hs from '@/content/hs/hs2022.json';

describe('HS 2022 data', () => {
  it('holds the full nomenclature', () => {
    expect(HS_VERSION).toBe('HS 2022');
    expect(hs.chapters.length).toBe(96);
    expect(hs.headings.length).toBeGreaterThan(1200);
    expect(hs.subheadings.length).toBeGreaterThan(5600);
    expect(hs.subheadings.every(([c]) => /^\d{6}$/.test(c))).toBe(true);
  });
});

describe('stem and tokens', () => {
  it('folds common plurals and drops filler words', () => {
    expect(stem('shoes')).toBe('shoe');
    expect(stem('boxes')).toBe('box');
    expect(stem('batteries')).toBe('battery');
    expect(stem('glass')).toBe('glass');
    expect(tokens('Bed linen of cotton, not knitted')).toEqual(['bed', 'linen', 'cotton', 'knitted']);
  });
});

describe('searchHs', () => {
  const top = (q: string, n = 3) => searchHs(q, n).map((m) => m.code);
  const chapters = (q: string, n = 3) => searchHs(q, n).map((m) => m.chapter.code);

  it('finds codes by product words', () => {
    expect(top('cotton bed linen', 5).some((c) => c.startsWith('6302'))).toBe(true);
    expect(chapters('roasted coffee')).toContain('09');
    expect(top('rice', 6).some((c) => c.startsWith('1006'))).toBe(true);
    expect(chapters('frozen shrimps prawns', 5)).toContain('03');
    expect(top('lithium ion accumulators', 5).some((c) => c.startsWith('8507'))).toBe(true);
  });

  it('finds codes by number, with or without the dot', () => {
    expect(top('6302', 20).every((c) => c.startsWith('6302'))).toBe(true);
    expect(top('8517.13')).toEqual(['851713']);
    expect(top('851713')).toEqual(['851713']);
  });

  it('returns heading and chapter context for each match', () => {
    const [m] = searchHs('851713');
    expect(m.display).toBe('8517.13');
    expect(m.heading.code).toBe('8517');
    expect(m.chapter.code).toBe('85');
    expect(m.heading.description.length).toBeGreaterThan(0);
  });

  it('returns nothing for empty or meaningless input', () => {
    expect(searchHs('')).toEqual([]);
    expect(searchHs('the of and')).toEqual([]);
    expect(searchHs('zzqxw')).toEqual([]);
  });

  it('looks up one code', () => {
    expect(getHs('6302.21')?.code).toBe('630221');
    expect(getHs('999999')).toBeNull();
  });

  it('understands everyday product words', () => {
    expect(top('mobile phone', 2)).toContain('851713');
    expect(top('solar panels', 3).some((c) => c.startsWith('8541'))).toBe(true);
    expect(chapters('leather shoes')).toEqual(['64', '64', '64']);
    expect(chapters('medicines in tablets')).toContain('30');
    expect(top('lithium ion battery', 1)).toEqual(['850760']);
  });
});
