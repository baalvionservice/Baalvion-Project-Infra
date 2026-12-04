/**
 * @file server/duty/index.ts
 * @description Duty and import tax for a product (HS6), origin and destination, read live
 * from the destination's official tariff. Supported now: United Kingdom (HMRC) and
 * United States (USITC). Other destinations return null: we show nothing rather than a guess.
 */
import { ukDuty } from './uk-tariff';
import { usDuty } from './us-hts';
import { isDutyDestination, type DutyResult } from './types';

export type { DutyLine, DutyResult } from './types';
export { DUTY_DESTINATIONS, isDutyDestination } from './types';

export async function officialDuty(hs6: string, origin: string, destination: string): Promise<DutyResult | null> {
  const dest = destination.toUpperCase();
  if (!/^\d{6}$/.test(hs6) || !isDutyDestination(dest)) return null;
  return dest === 'GB' ? ukDuty(hs6, origin) : usDuty(hs6, origin);
}
