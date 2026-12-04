import { describe, expect, it } from 'vitest';
import { sharedAgreements } from './one-search';
import type { AgreementView } from '@/server/gckb/public-read';

const agr = (recordKey: string, members: string[]): AgreementView => ({
  id: recordKey,
  recordKey,
  name: recordKey,
  memberCountryCodes: members,
});

describe('sharedAgreements', () => {
  const all = [agr('SAFTA', ['IND', 'PAK', 'LKA']), agr('CEPA', ['IN', 'AE']), agr('USMCA', ['US', 'MX', 'CA'])];
  const india = { code: 'IN', alpha3: 'IND' };

  it('keeps agreements that list both countries, by alpha-2 or alpha-3', () => {
    expect(sharedAgreements(all, india, { code: 'AE', alpha3: 'ARE' }).map((a) => a.recordKey)).toEqual(['CEPA']);
    expect(sharedAgreements(all, india, { code: 'LK', alpha3: 'LKA' }).map((a) => a.recordKey)).toEqual(['SAFTA']);
  });

  it('returns nothing when no agreement covers the route', () => {
    expect(sharedAgreements(all, india, { code: 'US', alpha3: 'USA' })).toEqual([]);
  });

  it('is case-insensitive', () => {
    expect(sharedAgreements([agr('X', ['in', 'ae'])], india, { code: 'AE' })).toHaveLength(1);
  });
});
