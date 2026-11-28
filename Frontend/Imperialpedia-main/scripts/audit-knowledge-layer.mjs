/**
 * Accuracy audit for the knowledge layer.
 *
 * Checks the *data*, not whether pages render. Every rule here exists because
 * the corresponding error actually shipped at some point during the build:
 * stale officeholders, fictional people, shadow ministers presented as
 * ministers, duplicate current offices, broken internal links.
 *
 * Exits non-zero if any BLOCKER fires, so it can gate a deploy.
 * Usage: node scripts/audit-knowledge-layer.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const generated = [
  ...read('src/data/people/india-leaders.json'),
  ...read('src/data/people/new-leaders.json'),
  ...read('src/data/people/generated.json'),
  ...read('src/data/people/institutions.json'),
  ...read('src/data/people/business.json'),
  ...read('src/data/people/central-banks.json'),
  ...read('src/data/people/institution-heads.json'),
  ...read('src/data/people/legislature-heads.json'),
  ...read('src/data/people/factbook.json'),
  ...read('src/data/people/ministers.json'),
  ...read('src/data/people/parliament.json'),
];
const countries = read('src/data/countries/countries.json');
const curatedDir = path.join(ROOT, 'src/data/people');
const curated = fs
  .readdirSync(curatedDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(curatedDir, f), 'utf8')))
  // Sync outputs are arrays of records, not single curated profiles — reading
  // one as a profile produces a phantom entry with no name or sources. Checked
  // by shape rather than by filename: the list of sync files was repeated in
  // four scripts and adding a fifth sync broke this one silently.
  .filter((parsed) => !Array.isArray(parsed));
const people = [...curated, ...generated];

const blockers = [];
const warnings = [];
const B = (msg) => blockers.push(msg);
const W = (msg) => warnings.push(msg);

// ── People ────────────────────────────────────────────────────────────────
const slugs = new Set();
for (const p of people) {
  if (slugs.has(p.slug)) B(`duplicate slug: ${p.slug}`);
  slugs.add(p.slug);

  if (!p.name || !p.slug || !p.positions?.length) B(`incomplete record: ${p.slug ?? p.name}`);
  if (!p.sources?.length) B(`no sources: ${p.slug}`);
  if (!p.lastVerified || !p.nextReview) B(`no verification metadata: ${p.slug}`);

  // Shadow/committee offices are not government offices.
  for (const pos of p.positions ?? []) {
    if (/\bshadow\b/i.test(pos.office) && !pos.end) {
      B(`shadow office presented as current: ${p.slug} — ${pos.office}`);
    }
    if (pos.start && pos.end && pos.start > pos.end) {
      B(`office ends before it starts: ${p.slug} — ${pos.office}`);
    }
    if (pos.start && pos.start.slice(0, 4) < '1900') {
      W(`implausible start date: ${p.slug} — ${pos.office} (${pos.start})`);
    }
  }

  // Every profile in this set is published as a current officeholder, so one
  // with no open position is presenting a former holder as serving.
  if ((p.positions ?? []).length && !p.positions.some((x) => !x.end)) {
    B(`no current office — former holder presented as serving: ${p.slug}`);
  }

  // Someone cannot currently hold the same office twice.
  const current = (p.positions ?? []).filter((x) => !x.end).map((x) => x.office);
  if (new Set(current).size !== current.length) {
    B(`same office listed twice as current: ${p.slug}`);
  }

  // Birth date sanity: alive, adult, not implausibly old.
  if (p.birthDate) {
    const age = (Date.now() - new Date(p.birthDate).getTime()) / (365.25 * 86400_000);
    if (age < 18) B(`implausible age (${age.toFixed(0)}): ${p.slug}`);
    if (age > 100) B(`impossible age (${age.toFixed(0)}) — wrong entity or bad date: ${p.slug}`);
  }

  // A photo without its licence cannot be published legally.
  if (p.photo && (!p.photo.licence || !p.photo.author || !p.photo.sourceUrl)) {
    B(`photo missing licence/author/source: ${p.slug}`);
  }
  if (p.photo && !fs.existsSync(path.join(ROOT, 'public', p.photo.src))) {
    B(`photo file missing on disk: ${p.slug} (${p.photo.src})`);
  }

  // Generated records must not claim human review.
  const isCurated = curated.some((c) => c.slug === p.slug);
  if (!isCurated && !/automated|unreviewed/i.test(p.verifiedBy ?? '')) {
    B(`generated record claims human verification: ${p.slug} — "${p.verifiedBy}"`);
  }
}

// ── Countries ─────────────────────────────────────────────────────────────
const countrySlugs = new Set();
for (const c of countries) {
  if (countrySlugs.has(c.slug)) B(`duplicate country slug: ${c.slug}`);
  countrySlugs.add(c.slug);
  if (!c.name || !c.slug) B(`incomplete country record: ${c.slug ?? c.name}`);

  // Leaders referenced from a country must resolve to a real profile.
  for (const l of c.leaders ?? []) {
    if (!slugs.has(l.slug)) B(`country ${c.slug} links missing profile: ${l.slug}`);
  }

  // Indicator years must be plausible and carry a value.
  for (const [k, v] of Object.entries(c.indicators ?? {})) {
    if (Array.isArray(v) || k === 'name') continue; // `name` is the label, not a series
    if (v && (typeof v.value !== 'number' || !v.year)) B(`country ${c.slug}: malformed indicator ${k}`);
    if (v?.year && (v.year < '1960' || v.year > String(new Date().getFullYear()))) {
      W(`country ${c.slug}: indicator ${k} has year ${v.year}`);
    }
  }
}

// ── Cross-links ───────────────────────────────────────────────────────────
const countryByIso = new Map(countries.map((c) => [c.iso2, c]));
for (const p of people) {
  for (const l of p.relatedPeople ?? []) {
    const target = l.href?.replace('/people/', '');
    if (target && !slugs.has(target)) B(`profile ${p.slug} links missing profile: ${target}`);
  }
  const iso = p.positions?.[0]?.iso2;
  // International organisation offices have no ISO by design — they answer to
  // an institution, not a state.
  if (iso && !countryByIso.has(iso)) W(`profile ${p.slug} has ISO ${iso} with no country record`);
  if (!iso && !['international-organization', 'business'].includes(p.positions?.[0]?.officeType)) {
    W(`profile ${p.slug} has no jurisdiction recorded`);
  }
}

// ── Country business data ─────────────────────────────────────────────────
// Every published figure has to carry the year it refers to and, for money,
// the currency it is in. An undated headcount is what put a decades-old
// 400,000 against R. J. Reynolds, and an uncurrencied revenue is unreadable.
const businessPath = 'src/data/countries/business.json';
let businessByIso = {};
if (fs.existsSync(path.join(ROOT, businessPath))) {
  businessByIso = read(businessPath);
  for (const [iso, entry] of Object.entries(businessByIso)) {
    if (!countryByIso.has(iso)) B(`business data for ISO ${iso} has no country record`);
    for (const c of entry.companies ?? []) {
      if (!c.name || /^Q\d+$/.test(c.name)) B(`company in ${iso} has no usable name (${c.wikidataId})`);
      if (!(c.employees > 0)) B(`company ${c.name} in ${iso} has no headcount`);
      if (!c.employeesAsOf) B(`company ${c.name} in ${iso} has an undated headcount`);
      if (c.revenue !== undefined && !c.revenueCurrency) B(`company ${c.name} in ${iso} has revenue with no currency`);
    }
    const ordered = (entry.companies ?? []).every((c, i, a) => i === 0 || a[i - 1].employees >= c.employees);
    if (!ordered) B(`companies for ${iso} are not ordered by headcount`);
    for (const x of entry.exchanges ?? []) {
      if (!x.name || /^Q\d+$/.test(x.name)) B(`exchange in ${iso} has no usable name`);
    }
  }
}

// ── Report ────────────────────────────────────────────────────────────────
const byCategory = {};
for (const p of people) byCategory[p.category] = (byCategory[p.category] ?? 0) + 1;

console.log('KNOWLEDGE LAYER AUDIT\n');
console.log(`  people    : ${people.length} (${curated.length} curated, ${generated.length} generated)`);
for (const [k, v] of Object.entries(byCategory).sort((a, b) => b[1] - a[1])) {
  console.log(`      ${k.padEnd(26)} ${v}`);
}
console.log(`  countries : ${countries.length}`);
const bizEntries = Object.values(businessByIso);
if (bizEntries.length) {
  console.log(`  companies : ${bizEntries.reduce((n, e) => n + (e.companies?.length ?? 0), 0)} across ${bizEntries.filter((e) => e.companies?.length).length} countries`);
  console.log(`  exchanges : ${bizEntries.reduce((n, e) => n + (e.exchanges?.length ?? 0), 0)}`);
}
console.log(`  photos    : ${people.filter((p) => p.photo).length}`);

console.log(`\n  BLOCKERS : ${blockers.length}`);
for (const m of blockers.slice(0, 25)) console.log(`    ✗ ${m}`);
if (blockers.length > 25) console.log(`    … and ${blockers.length - 25} more`);

console.log(`\n  WARNINGS : ${warnings.length}`);
for (const m of warnings.slice(0, 15)) console.log(`    ! ${m}`);
if (warnings.length > 15) console.log(`    … and ${warnings.length - 15} more`);

console.log(`\n  RESULT   : ${blockers.length ? 'FAIL — must be fixed before deploy' : 'PASS'}`);
process.exit(blockers.length ? 1 : 0);
