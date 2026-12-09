/**
 * @file server/duty/types.ts
 * @description The shape every official duty source is translated into. Rates are kept as
 * the source writes them ("12.00 %", "Free", "£ 1.20 / 100 kg"): nothing is converted or
 * estimated, so what we show can be checked against the source line by line.
 */

export interface DutyLine {
  /** The destination's own code, e.g. "6302210021" (UK) or "6302.21.50" (US). */
  code: string;
  description: string;
  /** The rate anyone pays without a preference ("third country" / "general"). */
  standard: string | null;
  /** The best preference the origin qualifies for, if any. */
  preference: { rate: string; scheme: string } | null;
  /** Extra duties that apply to this origin (anti-dumping, additional duties...). */
  additional: { label: string; rate: string }[];
  /** Import VAT or sales tax at the border, if the source publishes one. */
  vat: string | null;
}

export interface DutyResult {
  destination: 'GB' | 'US';
  origin: string;
  hs6: string;
  lines: DutyLine[];
  /** True when the HS6 has more national lines than we fetched. */
  truncated: boolean;
  source: { name: string; url: string; licence: string };
  /** Plain-language caveats specific to this destination. */
  notes: string[];
}

export const DUTY_DESTINATIONS = ['GB', 'US'] as const;
export type DutyDestination = (typeof DUTY_DESTINATIONS)[number];

export function isDutyDestination(code: string): code is DutyDestination {
  return (DUTY_DESTINATIONS as readonly string[]).includes(code.toUpperCase());
}
