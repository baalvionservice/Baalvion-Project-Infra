import { describe, expect, it } from 'vitest';
import { toSanctionsResult, SANCTIONS_SOURCES } from './sanctions-client';

const party = (code: string, extra: Record<string, unknown> = {}) => ({
  check: 'sanctioned_party',
  code,
  message: 'm',
  subject: 'Acme',
  details: { matched: 'ACME TRADING LLC', list_source: 'OFAC', program: 'SDGT', ...extra },
});

describe('toSanctionsResult', () => {
  it('reports clear when nothing on the lists matched', () => {
    const r = toSanctionsResult({ decision: 'clear', violations: [] });
    expect(r).toEqual({ status: 'CLEAR', confidence: 0, matches: [], sourcesChecked: SANCTIONS_SOURCES });
  });

  it('confirms an exact list match and names the entry, list and program', () => {
    const r = toSanctionsResult({ decision: 'block', violations: [party('SANCTIONED_PARTY_MATCH', { match_score: 0.98 })] });
    expect(r.status).toBe('CONFIRMED_MATCH');
    expect(r.confidence).toBe(0.98);
    expect(r.matches).toEqual([{ name: 'ACME TRADING LLC', source: 'OFAC', program: 'SDGT', sourceConfidence: 0.98 }]);
  });

  it('treats a near match as a possible match for a person to review', () => {
    const r = toSanctionsResult({ decision: 'review', violations: [party('SANCTIONED_PARTY_POTENTIAL_MATCH', { match_score: 0.81 })] });
    expect(r.status).toBe('POTENTIAL_MATCH');
    expect(r.confidence).toBe(0.81);
  });

  it('follows the service decision for a country-only hit', () => {
    const country = { check: 'sanctioned_country', code: 'SANCTIONED_COUNTRY_MATCH', subject: 'IR', details: { country: 'IR', list_source: 'OFAC', program: 'Iran sanctions' } };
    expect(toSanctionsResult({ decision: 'review', violations: [country] }).status).toBe('POTENTIAL_MATCH');
    expect(toSanctionsResult({ decision: 'block', violations: [country] }).status).toBe('CONFIRMED_MATCH');
    expect(toSanctionsResult({ decision: 'block', violations: [country] }).matches[0].name).toBe('IR');
  });

  it('ignores findings that are not about sanctions', () => {
    const r = toSanctionsResult({ decision: 'review', violations: [{ check: 'dual_use_goods', code: 'X', message: 'goods' }] });
    expect(r.status).toBe('CLEAR');
  });

  it('reads answers captured from trade-service report.build (real engine output)', () => {
    const exact = { decision: 'block', violations: [{ check: 'sanctioned_party', code: 'SANCTIONED_PARTY_MATCH', subject: 'House Trading Volga', details: { matched: 'Volga Trading House', list_source: 'OFAC', program: 'SDN', match_score: 0.97 } }] };
    expect(toSanctionsResult(exact)).toMatchObject({ status: 'CONFIRMED_MATCH', confidence: 0.97, matches: [{ name: 'Volga Trading House', source: 'OFAC', program: 'SDN' }] });
    const iran = { decision: 'block', violations: [{ check: 'sanctioned_country', code: 'SANCTIONED_COUNTRY_MATCH', subject: 'IR', details: { country: 'IR', list_source: 'OFAC', program: 'comprehensive_embargo' } }] };
    expect(toSanctionsResult(iran)).toMatchObject({ status: 'CONFIRMED_MATCH', matches: [{ name: 'IR', source: 'OFAC', program: 'comprehensive_embargo' }] });
    expect(toSanctionsResult({ decision: 'clear', violations: [] }).status).toBe('CLEAR');
  });
});
