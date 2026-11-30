// Facts a visitor can check or hold us to. Add nothing here that cannot be shown on request.
import { COMPANY } from './company';
import type { Point } from './story';

export const founded = new Date(COMPANY.incorporated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const TRUST_POINTS: Point[] = [
  ['A registered company', `${COMPANY.name}, incorporated in India on ${founded}.`],
  ['Written agreements', 'Services, share and exit terms are set out before work starts.'],
  ['No password sharing', 'Access uses each platform’s own permissions and can be withdrawn.'],
  ['Dual authorisation', 'No payment run is approved by the person who prepared it.'],
];

export const COMPANY_FACTS: [string, string][] = [
  ['Legal name', COMPANY.name],
  ['Corporate identity number', COMPANY.cin],
  ['Incorporated', `${founded}, India`],
  ['Office address', COMPANY.address],
  ['Email', COMPANY.email],
];
