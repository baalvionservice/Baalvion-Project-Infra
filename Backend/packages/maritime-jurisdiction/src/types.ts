/**
 * Inputs and outputs for the vessel-to-jurisdiction resolver.
 *
 * The resolver produces a *triage*, not advice: which instruments plausibly
 * govern an incident, which forums plausibly have competence, and — the part
 * that actually costs claimants their case — how long they have to bring it.
 * Every output carries the reasoning and the instrument it came from so a
 * lawyer can check the work rather than trust it.
 */

/** ISO 3166-1 alpha-2, uppercase. */
export type CountryCode = string;

export type IncidentType =
  | 'seafarer_injury'
  | 'seafarer_death'
  | 'crew_wages'
  | 'repatriation'
  | 'passenger_injury'
  | 'passenger_death'
  | 'cargo_loss'
  | 'cargo_damage'
  | 'collision'
  | 'oil_pollution'
  | 'bunker_pollution'
  | 'salvage'
  | 'general_average';

export type ClaimantRole =
  | 'seafarer'
  | 'passenger'
  | 'cargo_interest'
  | 'shipowner'
  | 'salvor'
  | 'third_party';

/** Where the incident happened. Drives which state can assert competence. */
export type LocationType =
  | 'high_seas'
  | 'territorial_waters'
  | 'internal_waters'
  | 'port'
  | 'unknown';

/** The vessel facts the resolver needs. Mirrors tradeops/vessel.js. */
export interface VesselFacts {
  imoNumber?: string;
  name?: string;
  /** ISO 3166-1 alpha-2 of the flag state. The single most important input. */
  flagCountry?: CountryCode;
  operatorName?: string;
  vesselType?: string;
  yearBuilt?: number;
  /** Gross tonnage, where known — some limitation regimes key off it. */
  grossTonnage?: number;
}

export interface IncidentFacts {
  type: IncidentType;
  claimantRole: ClaimantRole;
  /** ISO date. Limitation periods are computed from this. */
  incidentDate?: string;
  locationType?: LocationType;
  /** Coastal/port state where the incident occurred, where applicable. */
  locationCountry?: CountryCode;
  claimantNationality?: CountryCode;
  /** Owner or operator domicile, where known — a forum basis in its own right. */
  operatorDomicile?: CountryCode;
  /**
   * Jurisdiction named by a bill of lading or employment contract. Recorded
   * because it usually wins, not because it is always enforceable.
   */
  contractForum?: CountryCode;
  /** Where the carriage began and ended — Athens keys off both. */
  departureCountry?: CountryCode;
  destinationCountry?: CountryCode;
}

export interface ResolveInput {
  vessel: VesselFacts;
  incident: IncidentFacts;
}

export type RatificationStatus = 'party' | 'not_party' | 'unknown';

export interface ApplicableInstrument {
  id: string;
  name: string;
  /** The operative provision, where one article carries the rule. */
  article?: string;
  /** Why this instrument was selected, in plain words. */
  basis: string;
  /** Whether the flag state is a party, where the dataset knows. */
  flagStateStatus: RatificationStatus;
  /** In force internationally at all — the Rotterdam Rules are not. */
  inForce: boolean;
  notes?: string;
}

export type ForumBasis =
  | 'flag_state'
  | 'port_state'
  | 'coastal_state'
  | 'operator_domicile'
  | 'contract_forum'
  | 'claimant_domicile';

export interface CandidateForum {
  country: CountryCode;
  basis: ForumBasis;
  /**
   * How strongly this forum is indicated. Not a prediction of the outcome —
   * forum disputes are litigated, and a weak basis can still succeed.
   */
  strength: 'strong' | 'moderate' | 'weak';
  reason: string;
}

export interface LimitationPeriod {
  instrumentId: string;
  instrumentName: string;
  article?: string;
  /** Period in months, so a 1-year bar and an 18-month bar compare directly. */
  months: number;
  runsFrom: string;
  /** Computed only when an incident date was supplied. */
  expiresOn?: string;
  /** True when expiresOn is in the past relative to the evaluation date. */
  expired?: boolean;
  note?: string;
}

export interface ResolveResult {
  flagState?: CountryCode;
  flagStateName?: string;
  instruments: ApplicableInstrument[];
  forums: CandidateForum[];
  limitations: LimitationPeriod[];
  /** The earliest deadline across all limitations — what actually matters. */
  earliestDeadline?: LimitationPeriod;
  /** Facts that were missing and materially changed the answer. */
  unresolved: string[];
  /** Things a lawyer must check that this engine cannot decide. */
  cautions: string[];
  /** Always present. This output is triage, never advice. */
  disclaimer: string;
}
