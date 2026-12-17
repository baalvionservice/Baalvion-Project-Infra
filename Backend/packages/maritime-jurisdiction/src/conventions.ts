import type { CountryCode, IncidentType, RatificationStatus } from './types';

/**
 * The instruments that decide a maritime claim, and — the part that actually
 * loses cases — how long the claimant has.
 *
 * Time bars here are the treaty periods. National law frequently modifies
 * them (extension by agreement, suspension during negotiations, a different
 * period for contribution claims), so these are the outer frame a lawyer works
 * inside, never the final answer.
 */
export interface Convention {
  id: string;
  name: string;
  /** Short form used in the industry. */
  shortName?: string;
  /** False for instruments adopted but never brought into force. */
  inForce: boolean;
  inForceSince?: string;
  /** Incident types this instrument speaks to. */
  covers: IncidentType[];
  limitation?: {
    article: string;
    months: number;
    runsFrom: string;
    note?: string;
  };
  notes?: string;
}

export const CONVENTIONS: Record<string, Convention> = {
  MLC_2006: {
    id: 'MLC_2006',
    name: 'Maritime Labour Convention, 2006',
    shortName: 'MLC 2006',
    inForce: true,
    inForceSince: '2013-08-20',
    covers: ['seafarer_injury', 'seafarer_death', 'crew_wages', 'repatriation'],
    notes:
      'Sets the shipowner\'s liability for a seafarer\'s sickness or injury (Standard A4.2.1) and the ' +
      'right to repatriation (Regulation 2.5). It fixes no limitation period of its own — the time ' +
      'bar comes from the governing national law, which is why the forum question decides the ' +
      'deadline here. The United States has not ratified it.',
  },

  ATHENS_2002: {
    id: 'ATHENS_2002',
    name: 'Athens Convention relating to the Carriage of Passengers and their Luggage by Sea, 2002 Protocol',
    shortName: 'Athens 2002 (PAL)',
    inForce: true,
    inForceSince: '2014-04-23',
    covers: ['passenger_injury', 'passenger_death'],
    limitation: {
      article: 'Article 16',
      months: 24,
      runsFrom: 'disembarkation, or the date disembarkation should have taken place',
      note:
        'Two years. National law may extend it, but Article 16(3) caps any extension at three years ' +
        'from disembarkation (five in the case of death following injury).',
    },
    notes:
      'Strict liability up to 250,000 SDR per passenger for a shipping incident, then fault-based up ' +
      'to 400,000 SDR. Applies where the ship flies the flag of a State Party, the contract of ' +
      'carriage was made in one, or the place of departure or destination is in one (Article 2). ' +
      'Within the EU, Regulation 392/2009 applies it regardless of flag.',
  },

  JONES_ACT: {
    id: 'JONES_ACT',
    name: 'Jones Act (Merchant Marine Act 1920), 46 U.S.C. § 30104',
    shortName: 'Jones Act',
    inForce: true,
    covers: ['seafarer_injury', 'seafarer_death'],
    limitation: {
      article: '46 U.S.C. § 30106',
      months: 36,
      runsFrom: 'the date the cause of action arose',
      note: 'Three years. Applies to maritime personal injury and death actions generally.',
    },
    notes:
      'A United States remedy: a "seaman" may sue their employer for negligence, with a notably ' +
      'claimant-friendly causation standard. It is not automatically available to a foreign ' +
      'seafarer on a foreign-flag ship — courts weigh the Lauritzen v. Larsen factors (flag, ' +
      'claimant allegiance, owner allegiance, place of contract, forum access, shipowner base) to ' +
      'decide whether US law reaches the claim at all.',
  },

  HAGUE_VISBY: {
    id: 'HAGUE_VISBY',
    name: 'Hague-Visby Rules (1924 Convention as amended by the 1968 and 1979 Protocols)',
    shortName: 'Hague-Visby',
    inForce: true,
    covers: ['cargo_loss', 'cargo_damage'],
    limitation: {
      article: 'Article III rule 6',
      months: 12,
      runsFrom: 'delivery of the goods, or the date they should have been delivered',
      note:
        'One year, and short. It may be extended by agreement after the cause of action arises, ' +
        'which in practice is what the standard time extension letter does.',
    },
    notes:
      'Package limitation of 666.67 SDR per package or unit, or 2 SDR per kilogram of gross weight, ' +
      'whichever is higher (Article IV rule 5(a)). The United States applies COGSA, which enacts the ' +
      'older Hague Rules with a US$500 per package limit, not Hague-Visby.',
  },

  HAMBURG: {
    id: 'HAMBURG',
    name: 'United Nations Convention on the Carriage of Goods by Sea, 1978',
    shortName: 'Hamburg Rules',
    inForce: true,
    inForceSince: '1992-11-01',
    covers: ['cargo_loss', 'cargo_damage'],
    limitation: {
      article: 'Article 20',
      months: 24,
      runsFrom: 'delivery, or the last day on which the goods should have been delivered',
    },
    notes:
      'A cargo regime more favourable to cargo interests than Hague-Visby, but adopted mainly by ' +
      'smaller trading states, so it rarely governs a major trade lane.',
  },

  ROTTERDAM: {
    id: 'ROTTERDAM',
    name: 'UN Convention on Contracts for the International Carriage of Goods Wholly or Partly by Sea, 2008',
    shortName: 'Rotterdam Rules',
    inForce: false,
    covers: ['cargo_loss', 'cargo_damage'],
    limitation: {
      article: 'Article 62',
      months: 24,
      runsFrom: 'delivery, or the date the goods should have been delivered',
    },
    notes:
      'Adopted in 2008 and still not in force — it requires twenty ratifications and has only a ' +
      'handful. Listed so it is visibly ruled out rather than silently missing.',
  },

  CLC_1992: {
    id: 'CLC_1992',
    name: 'International Convention on Civil Liability for Oil Pollution Damage, 1992',
    shortName: 'CLC 1992',
    inForce: true,
    inForceSince: '1996-05-30',
    covers: ['oil_pollution'],
    limitation: {
      article: 'Article VIII',
      months: 36,
      runsFrom: 'the date the damage occurred',
      note:
        'Three years from the damage, and in no case more than six years from the incident — so the ' +
        'long-stop can expire before the claimant knows the full loss.',
    },
    notes:
      'Channels liability for persistent oil cargo pollution from tankers to the registered owner, ' +
      'who must carry insurance. The United States is not a party; it applies the Oil Pollution Act ' +
      'of 1990 instead, with materially different limits and defences.',
  },

  BUNKERS_2001: {
    id: 'BUNKERS_2001',
    name: 'International Convention on Civil Liability for Bunker Oil Pollution Damage, 2001',
    shortName: 'Bunkers Convention',
    inForce: true,
    inForceSince: '2008-11-21',
    covers: ['bunker_pollution'],
    limitation: {
      article: 'Article 8',
      months: 36,
      runsFrom: 'the date the damage occurred',
      note: 'Three years from the damage, and never more than six years from the incident.',
    },
    notes:
      'Covers pollution from a ship\'s own fuel rather than its cargo, which is what applies to the ' +
      'great majority of vessels — every ship that is not a laden tanker.',
  },

  SALVAGE_1989: {
    id: 'SALVAGE_1989',
    name: 'International Convention on Salvage, 1989',
    shortName: 'Salvage Convention',
    inForce: true,
    inForceSince: '1996-07-14',
    covers: ['salvage'],
    limitation: {
      article: 'Article 23',
      months: 24,
      runsFrom: 'the date the salvage operations terminated',
    },
    notes:
      'Includes the special compensation regime for salvors who prevent environmental damage, which ' +
      'is where most modern salvage disputes actually sit.',
  },

  LLMC_1996: {
    id: 'LLMC_1996',
    name: 'Convention on Limitation of Liability for Maritime Claims 1976, as amended by the 1996 Protocol',
    shortName: 'LLMC 1996',
    inForce: true,
    inForceSince: '2004-05-13',
    covers: ['collision', 'passenger_injury', 'passenger_death', 'cargo_loss', 'cargo_damage'],
    notes:
      'Not a liability regime but a cap on it: the shipowner may limit total exposure by reference to ' +
      'tonnage, unless the loss resulted from a personal act or omission committed with intent or ' +
      'recklessly and with knowledge that loss would probably result. It usually decides what a claim ' +
      'is actually worth. The United States is not a party and applies its own Limitation of ' +
      'Liability Act of 1851.',
  },

  YORK_ANTWERP: {
    id: 'YORK_ANTWERP',
    name: 'York-Antwerp Rules (General Average)',
    shortName: 'York-Antwerp Rules',
    inForce: true,
    covers: ['general_average'],
    notes:
      'Not a treaty and not ratified by anyone: a set of rules that binds only because the bill of ' +
      'lading or charterparty incorporates it, so the governing edition (1994, 2004, 2016) is the ' +
      'one the contract names. Where a general average is declared, every cargo interest on the ' +
      'voyage contributes pro rata to the sacrifice — including cargo that arrived undamaged.',
  },
};

/**
 * Which states are party to which instrument.
 *
 * Deliberately partial. It carries the major flag registries and the large
 * maritime nations, because a wrong "not a party" is worse than an honest
 * "unknown" — the resolver returns `unknown` for anything absent rather than
 * inferring. Verify against the IMO status-of-conventions list before relying
 * on it; ratifications change and denunciations happen.
 */
export const RATIFICATIONS_VERIFIED_ON = '2026-09-06';
export const RATIFICATIONS_SOURCE =
  'https://www.imo.org/en/About/Conventions/Pages/StatusOfConventions.aspx';

const PARTIES: Record<string, CountryCode[]> = {
  // Widely ratified; listed for the largest registries and maritime states.
  MLC_2006: [
    'PA', 'LR', 'MH', 'BS', 'MT', 'CY', 'SG', 'HK', 'CN', 'GR', 'NO', 'DK', 'GB', 'NL', 'DE',
    'FR', 'IT', 'ES', 'PT', 'BE', 'SE', 'FI', 'PL', 'IE', 'JP', 'KR', 'IN', 'PH', 'ID', 'TR',
    'RU', 'AG', 'VU', 'BZ', 'CW', 'MY', 'VN', 'TH', 'ZA', 'BR', 'AR', 'CL', 'PE', 'CA', 'AU',
    'NZ', 'MA', 'EG', 'NG', 'GH', 'KE', 'TZ',
  ],
  ATHENS_2002: [
    'GB', 'NO', 'DK', 'SE', 'FI', 'NL', 'DE', 'FR', 'IT', 'ES', 'PT', 'BE', 'IE', 'GR', 'MT',
    'CY', 'PL', 'HR', 'SI', 'BG', 'RO', 'LV', 'LT', 'EE', 'PA', 'MH', 'BS', 'LR', 'SG', 'RS',
  ],
  HAGUE_VISBY: [
    'GB', 'NO', 'DK', 'SE', 'FI', 'NL', 'DE', 'FR', 'IT', 'ES', 'BE', 'GR', 'PL', 'HK', 'SG',
    'AU', 'NZ', 'ZA', 'CA', 'JP', 'KR', 'RU', 'MT', 'CY', 'LK', 'LB', 'SY',
  ],
  HAMBURG: [
    'CL', 'EG', 'MA', 'TZ', 'TN', 'UG', 'ZM', 'BB', 'BW', 'BF', 'CM', 'GM', 'GN', 'JO', 'KE',
    'LB', 'LS', 'MW', 'NG', 'PY', 'RO', 'SN', 'SL', 'CZ', 'AT', 'HU', 'GE', 'AL',
  ],
  CLC_1992: [
    'PA', 'LR', 'MH', 'BS', 'MT', 'CY', 'SG', 'HK', 'CN', 'GR', 'NO', 'DK', 'GB', 'NL', 'DE',
    'FR', 'IT', 'ES', 'PT', 'BE', 'SE', 'FI', 'PL', 'IE', 'JP', 'KR', 'IN', 'PH', 'ID', 'TR',
    'RU', 'AU', 'NZ', 'CA', 'ZA', 'BR', 'AR', 'CL', 'MY', 'VN', 'TH', 'EG', 'NG', 'GH', 'KE',
  ],
  BUNKERS_2001: [
    'PA', 'LR', 'MH', 'BS', 'MT', 'CY', 'SG', 'HK', 'CN', 'GR', 'NO', 'DK', 'GB', 'NL', 'DE',
    'FR', 'IT', 'ES', 'PT', 'BE', 'SE', 'FI', 'PL', 'IE', 'JP', 'KR', 'IN', 'TR', 'RU', 'AU',
    'NZ', 'CA', 'ZA', 'BR', 'MY', 'VN', 'NG', 'KE',
  ],
  SALVAGE_1989: [
    'GB', 'NO', 'DK', 'SE', 'FI', 'NL', 'DE', 'FR', 'IT', 'ES', 'GR', 'IE', 'PL', 'PA', 'LR',
    'MH', 'BS', 'MT', 'CY', 'SG', 'HK', 'CN', 'JP', 'KR', 'IN', 'RU', 'CA', 'AU', 'NZ', 'US',
  ],
  LLMC_1996: [
    'GB', 'NO', 'DK', 'SE', 'FI', 'NL', 'DE', 'FR', 'ES', 'IE', 'GR', 'MT', 'CY', 'PL', 'PA',
    'LR', 'MH', 'BS', 'SG', 'HK', 'CN', 'JP', 'IN', 'TR', 'RU', 'AU', 'CA',
  ],
};

/**
 * States explicitly *not* party where that absence changes the answer and is
 * well established. Recorded separately so it can be asserted rather than
 * inferred from a list that was never meant to be exhaustive.
 */
const NON_PARTIES: Record<string, CountryCode[]> = {
  MLC_2006: ['US'],
  ATHENS_2002: ['US'],
  CLC_1992: ['US'],
  LLMC_1996: ['US'],
  HAGUE_VISBY: ['US'],
};

export function ratificationStatus(
  conventionId: string,
  country?: CountryCode,
): RatificationStatus {
  if (!country) return 'unknown';
  const cc = country.toUpperCase();
  if (NON_PARTIES[conventionId]?.includes(cc)) return 'not_party';
  if (PARTIES[conventionId]?.includes(cc)) return 'party';
  return 'unknown';
}

/** Instruments that speak to a given incident type. */
export function conventionsFor(type: IncidentType): Convention[] {
  return Object.values(CONVENTIONS).filter((c) => c.covers.includes(type));
}
