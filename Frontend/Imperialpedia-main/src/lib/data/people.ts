import type { PersonEntity } from '@/types/person';
import narendraModi from '@/data/people/narendra-modi.json';

/**
 * Bundled person records. These are the static fallback layer, mirroring how
 * `loaders.ts` treats the other entity types: the CMS is authoritative once it
 * holds a record, and this set keeps the routes working before it does.
 */
const PEOPLE = [narendraModi] as unknown as PersonEntity[];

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
