/**
 * The person sync outputs, in precedence order: most distinctive office first,
 * so a person published by two syncs keeps the record that leads with the more
 * interesting half of what they do.
 *
 * Kept in one place because it was previously repeated in six scripts, and
 * adding a fifth sync broke the audit silently — it read the new array as a
 * single curated profile and produced a phantom record with no name or sources.
 *
 * Anything else in src/data/people is a hand-written profile: one object per
 * file, not an array. Where a script needs to tell them apart it should check
 * the shape rather than the filename.
 */
export const SYNC_FILES = [
  'india-leaders.json',
  'new-leaders.json',
  'institutions.json',
  'institution-heads.json',
  'generated.json',
  'business.json',
  'central-banks.json',
  'ministers.json',
  'parliament.json',
  'legislature-heads.json',
  'factbook.json',
];
