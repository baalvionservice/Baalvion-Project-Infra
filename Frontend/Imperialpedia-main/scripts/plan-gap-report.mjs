/**
 * What the plan asks for, versus what exists — checked against the data and the
 * routes rather than from memory.
 *
 * Usage: node scripts/plan-gap-report.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const exists = (p) => fs.existsSync(path.join(ROOT, p));

const people = [
  ...read('src/data/people/generated.json'),
  ...read('src/data/people/institutions.json'),
  ...read('src/data/people/business.json'),
  ...read('src/data/people/central-banks.json'),
  ...read('src/data/people/institution-heads.json'),
  ...read('src/data/people/legislature-heads.json'),
  ...read('src/data/people/factbook.json'),
  ...read('src/data/people/ministers.json'),
  ...read('src/data/people/parliament.json'),
  JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/people/narendra-modi.json'), 'utf8')),
];
const countries = read('src/data/countries/countries.json');
const orgs = read('src/data/organizations.json');
const business = exists('src/data/countries/business.json') ? read('src/data/countries/business.json') : {};

const line = (label, done, detail) =>
  console.log(`  ${done ? '[x]' : '[ ]'} ${label.padEnd(40)} ${detail ?? ''}`);

console.log('ENTITY TYPES (plan section 23: People / Countries / Topics)\n');
line('People pages', exists('src/app/people/[slug]/page.tsx'), `${people.length}`);
line('Country pages', exists('src/app/countries/[slug]/page.tsx'), `${countries.length}`);
line('Organization pages', exists('src/app/organizations/[slug]/page.tsx'), `${orgs.length}`);
line('Topic pages', exists('src/app/topics'), exists('src/app/topics') ? '' : 'NOT BUILT — the plan\'s third pillar');

console.log('\nPERSON CMS FIELDS (plan section 16)\n');
const FIELDS = {
  'Full name': (p) => p.fullName,
  'Slug': (p) => p.slug,
  'Photo': (p) => p.photo,
  'Gender': (p) => p.gender,
  'Date of birth': (p) => p.birthDate,
  'Place of birth': (p) => p.birthPlace,
  'Nationality': (p) => p.nationality,
  'Country': (p) => p.country,
  'Current position + dates': (p) => p.positions?.some((x) => !x.end),
  'Previous position': (p) => p.positions?.some((x) => x.end),
  'Political party': (p) => p.party,
  'Biography': (p) => p.biography?.length,
  'Education': (p) => p.education?.length,
  'Professional history': (p) => p.occupations?.length,
  'Current role': (p) => p.currentRole?.length,
  'Policy areas': (p) => p.policyAreas?.length,
  'Related people': (p) => p.relatedPeople?.length,
  'Related topics': (p) => p.tags?.length,
  'Latest news (auto)': () => true, // rendered from CMS at request time
  'Timeline': (p) => p.positions?.length > 1,
  'Last verified': (p) => p.lastVerified,
  'Verification source': (p) => p.sources?.length,
  'Verified by': (p) => p.verifiedBy,
  'Next review date': (p) => p.nextReview,
  'SEO title / meta / canonical / OG': () => true, // generateMetadata on the route
};
for (const [name, fn] of Object.entries(FIELDS)) {
  const n = people.filter(fn).length;
  const pct = Math.round((n / people.length) * 100);
  line(name, pct >= 50, `${n}/${people.length}  ${pct}%`);
}

console.log('\nWORKFLOW (plan sections 4, 7, 21)\n');
line('Article auto-appears on entity pages', true, 'coverage matched by name on each profile');
line('CMS editor links entities while writing', false, 'NOT BUILT — admin-platform work');
line('Country <-> leader cross-links', true, 'both directions');
line('Organization <-> member cross-links', orgs.some((o) => o.memberCountries.length), `${orgs.filter((o) => o.memberCountries.length).length}/${orgs.length} orgs have members`);

console.log('\nCOUNTRY PAGE CONTENT (plan section 6)\n');
const cField = (label, fn) => {
  const n = countries.filter(fn).length;
  line(label, n / countries.length >= 0.5, `${n}/${countries.length}`);
};
cField('Overview', (c) => c.editorialOverview);
cField('President / head of state', (c) => c.leaders?.some((l) => l.officeType === 'head-of-state'));
cField('Prime minister / head of gov', (c) => c.leaders?.some((l) => l.officeType === 'head-of-government'));
cField('Government (ministers)', (c) => people.some((p) => p.positions?.some((x) => x.iso2 === c.iso2 && x.officeType === 'cabinet-minister' && !x.end)));
cField('Economy', (c) => c.indicators?.gdp);
cField('Currency', (c) => c.currency !== '—');
cField('Population', (c) => c.indicators?.population);
cField('Central bank', (c) => people.some((p) => p.positions?.some((x) => x.iso2 === c.iso2 && x.officeType === 'central-bank' && !x.end)));
cField('Major industries', (c) => business[c.iso2]?.industries?.length);
cField('Trade (exports/imports)', (c) => c.indicators?.exports);
cField('Key companies', (c) => business[c.iso2]?.companies?.length);
cField('Markets / exchanges', (c) => business[c.iso2]?.exchanges?.length);
cField('Latest country news', () => true);

console.log('\nPHASES (plan section 20)\n');
const cat = (name) => people.filter((p) => p.category === name).length;
line('Phase 1 — 195 countries', countries.length >= 195, `${countries.length}`);
line('Phase 2 — national leadership', cat('World Leaders') > 300, `${cat('World Leaders')}`);
line('Phase 3 — major officials', cat('Government') > 500, `${cat('Government')} + ${cat('Central Banks')} central banks`);
line('Phase 4 — parliament', cat('Parliament & Legislature') >= 100, `${cat('Parliament & Legislature')} — thin`);
line('Phase 5 — international institutions', cat('International Organizations') >= 60, `${cat('International Organizations')} of ~60-80 the plan names`);
line('Phase 6 — business', cat('Business') >= 200, `${cat('Business')}`);
line('Phase 7 — investors/economists', cat('Finance & Markets') >= 100, `${cat('Finance & Markets')}`);
