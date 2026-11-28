import type { PersonEntity, PersonPhoto, PersonPosition, PersonSource } from '@/types/person';
import narendraModi from '@/data/people/narendra-modi.json';
import indiaLeaders from '@/data/people/india-leaders.json';
import draftedBiographies from '@/data/people-biographies.json';
import auditFlags from '@/data/countries/audit-flags.json';
import newLeaders from '@/data/people/new-leaders.json';
import positionUpdates from '@/data/people-position-updates.json';
import generated from '@/data/people/generated.json';
import institutions from '@/data/people/institutions.json';
import business from '@/data/people/business.json';
import factbook from '@/data/people/factbook.json';
import ministers from '@/data/people/ministers.json';
import parliament from '@/data/people/parliament.json';
import centralBanks from '@/data/people/central-banks.json';
import institutionHeads from '@/data/people/institution-heads.json';
import legislatureHeads from '@/data/people/legislature-heads.json';

/**
 * Bundled person records: hand-curated profiles merged over the output of
 * scripts/ingest-people.mjs. Curated always wins by slug — the sync must never
 * overwrite an editorially written profile with a Level B structured record.
 * Mirrors how `loaders.ts` treats the other entity types: the CMS becomes
 * authoritative once it holds a record; this set keeps the routes working
 * before it does.
 */
const CURATED = [narendraModi] as unknown as PersonEntity[];
const curatedSlugs = new Set(CURATED.map((p) => p.slug));
const SYNCED = [
  // Indian leaders added from a role list; each is unreviewed until an editor reads it.
  ...(indiaLeaders as unknown as PersonEntity[]),
  // Office holders added by hand after a change of government.
  ...(newLeaders as unknown as PersonEntity[]),
  ...(generated as unknown as PersonEntity[]),
  ...(institutions as unknown as PersonEntity[]),
  ...(institutionHeads as unknown as PersonEntity[]),
  ...(business as unknown as PersonEntity[]),
  // Central bank governors the national-leader sync could not reach, whose
  // records are thinner than the ones it produced, so they sit behind it.
  ...(centralBanks as unknown as PersonEntity[]),
  // Single-source gap-fill, deliberately last: a corroborated record for the
  // same person always wins the first-match dedupe below.
  ...(ministers as unknown as PersonEntity[]),
  ...(parliament as unknown as PersonEntity[]),
  ...(legislatureHeads as unknown as PersonEntity[]),
  ...(factbook as unknown as PersonEntity[]),
];
// One person can appear in more than one sync (an EU commissioner who is also a
// national minister); first wins, and curated always outranks both.
const seenSynced = new Set<string>();
const MERGED: PersonEntity[] = [
  ...CURATED,
  ...SYNCED.filter((p) => {
    if (curatedSlugs.has(p.slug) || seenSynced.has(p.slug)) return false;
    seenSynced.add(p.slug);
    return true;
  }),
];

type PositionUpdate = PersonPosition & {
  source: PersonSource;
  /** Titles of earlier offices that the new one supersedes. */
  replaces?: string[];
  biography?: string[];
  photo?: PersonPhoto;
};

/** Draft biographies replace the stored text and hold the page back until an editor approves it. */
const drafts = draftedBiographies as unknown as Record<string, Partial<PersonEntity>>;
const officeEnded = new Set(
  Object.values(auditFlags.countries as Record<string, { hide?: string[] }>).flatMap((c) => c.hide ?? []),
);
const PEOPLE: PersonEntity[] = MERGED.map((stored) => {
  const person: PersonEntity = officeEnded.has(stored.slug)
    ? {
        ...stored,
        reviewStatus: 'unreviewed',
        officeNotice: 'Our records check suggests an office listed here has ended. An editor has not yet confirmed it.',
      }
    : stored;
  const update = (positionUpdates as unknown as Record<string, PositionUpdate>)[person.slug];
  if (update) {
    const { source, replaces, biography, photo, ...position } = update;
    return {
      ...person,
      // Replaced offices have no confirmed end date, so they leave the timeline.
      positions: [position, ...person.positions.filter((p) => !replaces?.includes(p.office))],
      description: position.end ? `Former ${position.office}.` : `${position.office}.`,
      biography: biography ?? person.biography,
      photo: photo ?? person.photo,
      // Both were recorded for the previous office.
      officeHistory: undefined,
      relatedPeople: undefined,
      sources: [...person.sources, source],
      reviewStatus: 'unreviewed',
    };
  }
  const draft = drafts[person.slug];
  if (!draft) return person;
  return {
    ...person,
    ...draft,
    sources: [...person.sources, ...(draft.sources ?? [])],
    reviewStatus: 'unreviewed',
  };
});

export function listPeople(): PersonEntity[] {
  return PEOPLE;
}

export function getPersonBySlug(slug: string): PersonEntity | undefined {
  return PEOPLE.find((p) => p.slug === slug);
}

/** Current offices are those with no recorded end date. */
export function currentPositions(person: PersonEntity) {
  return person.positions.filter((p) => !p.end);
}

export function primaryPosition(person: PersonEntity) {
  const current = currentPositions(person);
  return (
    current.find((p) => p.officeType === 'head-of-government') ??
    current.find((p) => p.officeType === 'head-of-state') ??
    current[0] ??
    person.positions[0]
  );
}

/**
 * Career timeline, most recent first. Undated entries sort last rather than
 * being dropped — an office without a confirmed start date is still a fact.
 */
export function careerTimeline(person: PersonEntity) {
  return [...person.positions].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''));
}

export function isReviewOverdue(person: PersonEntity, now = new Date()): boolean {
  return new Date(person.nextReview) < now;
}

/**
 * The People taxonomy. Slugs share the /people/* namespace with person slugs,
 * so the [slug] route resolves categories first — a category can never be
 * shadowed by a person, and these slugs are reserved.
 *
 * Fixed up front, before profiles are generated at scale: moving indexed URLs
 * later means redirects and lost equity, so the taxonomy is the one thing we
 * do not want to improvise per ingestion run.
 */
export interface PeopleCategory {
  slug: string;
  /** Must match PersonEntity.category exactly. */
  name: string;
  /** Rendered as the sub-hub intro — written for the query the page answers. */
  description: string;
}

export const PEOPLE_CATEGORIES: PeopleCategory[] = [
  {
    slug: 'world-leaders',
    name: 'World Leaders',
    description:
      'Current heads of state and heads of government, with the office held, the date it began, and the sources each profile was verified against.',
  },
  {
    slug: 'government',
    name: 'Government',
    description:
      'Foreign, finance, defence and other senior cabinet ministers shaping national policy.',
  },
  {
    slug: 'central-banks',
    name: 'Central Banks',
    description:
      'Central bank governors and senior monetary policymakers — the officials whose decisions move rates, currencies and markets.',
  },
  {
    slug: 'parliament',
    name: 'Parliament & Legislature',
    description:
      'Speakers, majority and opposition leaders, and the legislators who recur in national coverage.',
  },
  {
    slug: 'international-organizations',
    name: 'International Organizations',
    description:
      'Leadership of the UN, IMF, World Bank, WTO, NATO, the EU and the other institutions that frame global policy.',
  },
  {
    slug: 'business',
    name: 'Business',
    description:
      'Chief executives, founders and chairs of systemically important and globally recognised companies.',
  },
  {
    slug: 'finance',
    name: 'Finance & Markets',
    description:
      'Investors, fund managers and economists whose views and positions move markets.',
  },
  {
    slug: 'other',
    name: 'Other Public Figures',
    description: 'Public figures covered by Imperialpedia outside the core categories.',
  },
];

export function getCategoryBySlug(slug: string): PeopleCategory | undefined {
  return PEOPLE_CATEGORIES.find((c) => c.slug === slug);
}

export function peopleInCategory(name: string): PersonEntity[] {
  return listPeople()
    .filter((p) => (p.category || 'Other Public Figures') === name)
    .sort((a, b) => a.name.localeCompare(b.name));
}
