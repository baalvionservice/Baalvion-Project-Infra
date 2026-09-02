/**
 * Enforce one record per person across the sync files.
 *
 * People legitimately hold offices that different syncs each claim: the
 * president of the Eurogroup is also a national finance minister, and a head of
 * government can also be a billionaire founder. Each sync excludes people the
 * earlier ones published, but that only holds while they run in order — a
 * re-run of an earlier sync can pick up someone a later one already has.
 *
 * Precedence runs from the most distinctive office to the least: a curated
 * profile first, then an international institution, then national leadership,
 * then a national portfolio. Leading a page with "Finance Minister" when the
 * person also chairs the Eurogroup is accurate about the less interesting half.
 *
 * Usage: node scripts/dedupe-people.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'src/data/people');
const DRY = process.argv.includes('--dry-run');

/** Most distinctive first; a later file loses the duplicate. */
const PRECEDENCE = [
  'institutions.json',
  'generated.json',
  'business.json',
  'central-banks.json',
  'ministers.json',
  'parliament.json',
  'factbook.json',
];

/**
 * A middle-initial slug ("donald-j-trump" beside "donald-trump") is the same
 * person under a different spelling — the Factbook and the Wikidata syncs do
 * not agree on how to write a name. Matched on normalised name rather than
 * exact slug so this class of duplicate is caught too.
 */
const normName = (n) =>
  n
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .join(' ');

const curated = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')))
  .filter((parsed) => !Array.isArray(parsed));
const seen = new Set(curated.map((c) => c.slug));
const seenNames = new Set(curated.map((c) => normName(c.name)));

let removed = 0;
const report = [];

for (const file of PRECEDENCE) {
  const p = path.join(DIR, file);
  if (!fs.existsSync(p)) continue;
  const records = JSON.parse(fs.readFileSync(p, 'utf8'));
  const kept = records.filter((r) => {
    const nn = normName(r.name);
    if (seen.has(r.slug) || seenNames.has(nn)) {
      report.push(`${r.slug} removed from ${file} (duplicate of an earlier record)`);
      removed++;
      return false;
    }
    seen.add(r.slug);
    seenNames.add(nn);
    return true;
  });
  if (kept.length !== records.length && !DRY) {
    fs.writeFileSync(p, JSON.stringify(kept, null, 1));
  }
  console.log(`  ${file.padEnd(20)} ${String(kept.length).padStart(5)} kept${kept.length !== records.length ? `, ${records.length - kept.length} duplicate(s) removed` : ''}`);
}

console.log(`\n${removed} duplicate record${removed === 1 ? '' : 's'} removed${DRY ? ' (dry run)' : ''}`);
for (const r of report) console.log(`  ${r}`);
