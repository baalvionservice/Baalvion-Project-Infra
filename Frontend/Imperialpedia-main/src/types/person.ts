import { BaseEntity } from './entity';

/**
 * Office is modelled separately from the person so a leadership change is a
 * status flip on a dated record, not a rewrite of the biography. A former head
 * of government keeps their historical entry with an `end` date; the successor
 * gets a new one. Nothing about the past has to be edited to record the present.
 */
export type OfficeType =
  | 'head-of-state'
  | 'head-of-government'
  | 'cabinet-minister'
  | 'central-bank'
  | 'legislature'
  | 'international-organization'
  | 'business'
  | 'other';

export interface PersonPosition {
  /** Office title exactly as held, e.g. "Prime Minister of India". */
  office: string;
  officeType: OfficeType;
  /** Country or organization the office belongs to. */
  jurisdiction: string;
  /** ISO 3166-1 alpha-2 where the office is national. */
  iso2?: string;
  /** ISO 8601 date. Absent where the public record does not fix one. */
  start?: string;
  /** Absent means currently held. */
  end?: string;
  party?: string;
}

/**
 * Every image carries its licence with it. Wikimedia-sourced portraits are
 * usable commercially but nearly all require attribution, so the credit line is
 * part of the record rather than something the template is trusted to remember.
 */
export interface PersonPhoto {
  /** Self-hosted path under /public. We do not hotlink Wikimedia. */
  src: string;
  width: number;
  height: number;
  alt: string;
  licence: string;
  author: string;
  /** Canonical file page, for readers verifying the licence claim. */
  sourceUrl: string;
}

export type SourceTier = 1 | 2 | 3;

export interface PersonSource {
  /** 1 = official government/institution, 2 = established newsroom, 3 = reference database. */
  tier: SourceTier;
  label: string;
  url: string;
  /** ISO date the value was read. Makes every claim auditable after the fact. */
  retrieved: string;
}

/** Curated link out of the profile. Only ever points at a route that resolves. */
export interface PersonLink {
  href: string;
  label: string;
}

export interface PersonEntity extends BaseEntity {
  type: 'person';
  fullName: string;
  photo?: PersonPhoto;
  /** As recorded; rendered only where present. */
  gender?: string;
  birthDate?: string;
  birthPlace?: string;
  nationality?: string;
  party?: string;
  officialWebsite?: string;
  /** Wikidata QID — the join key for automated re-verification. */
  wikidataId?: string;

  /** Current offices first. Ordered by start date descending at render time. */
  positions: PersonPosition[];

  /** Original editorial prose. Never copied from a CC BY-SA source. */
  biography: string[];
  currentRole?: string[];

  /** Institutions attended, as recorded. */
  education?: string[];
  /** Recorded occupations beyond the office itself. */
  occupations?: string[];
  /** Languages spoken, written or signed, as recorded. */
  languages?: string[];
  /** Honours and awards received. */
  awards?: string[];

  /** Previous holders of the primary office, latest first — real succession. */
  officeHistory?: { name: string; slug?: string; start?: string; end?: string }[];

  policyAreas?: PersonLink[];
  internationalRelations?: PersonLink[];
  relatedPeople?: PersonLink[];
  relatedRegions?: PersonLink[];

  sources: PersonSource[];

  /** Set until an editor has read the record: the page is then noindex and left out of the sitemap. */
  reviewStatus?: 'unreviewed';
  /** Shown when an automated check suggests a listed office has ended. */
  officeNotice?: string;

  /**
   * Verification metadata is required, not optional. A political profile with
   * no review date is a liability — offices change without notice.
   */
  lastVerified: string;
  verifiedBy: string;
  nextReview: string;
  /** Volatile offices get a 7-day cycle; stable records 30-90 days. */
  reviewIntervalDays: number;
}
