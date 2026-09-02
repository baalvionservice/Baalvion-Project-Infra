/**
 * Coverage report — what the plan asks for vs what the layer actually holds.
 *
 * "All phases run" is not the same as "no gaps": a phase can complete while
 * leaving most countries without a finance minister on file. This measures the
 * per-country and per-institution coverage the document specifies, so the
 * remaining work is a list rather than an impression.
 *
 * Usage: node scripts/coverage-report.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const people = [
  ...read('src/data/people/generated.json'),
  ...read('src/data/people/institutions.json'),
  ...read('src/data/people/business.json'),
  ...read('src/data/people/factbook.json'),
  ...read('src/data/people/ministers.json'),
  ...read('src/data/people/parliament.json'),
];
const countries = read('src/data/countries/countries.json');

const officesOf = (iso) =>
  people
    .filter((p) => p.positions?.some((x) => x.iso2 === iso))
    .flatMap((p) => p.positions.filter((x) => x.iso2 === iso && !x.end).map((x) => x.office));

/** Roles the plan names explicitly for every relevant country. */
const REQUIRED = {
  'head of state': /president|monarch|king|queen|emir|sultan|governor.general|head of state|supreme leader/i,
  'head of government': /prime minister|chancellor|premier|taoiseach|head of government|president of the (government|council of ministers)/i,
  'foreign minister': /foreign|external affairs/i,
  'finance minister': /financ|treasur|exchequer|budget/i,
  'defence minister': /defen[cs]e|armed forces/i,
  'central bank': /governor|central bank|chair.*(reserve|bank)|president of the.*bank/i,
  'interior minister': /interior|home affairs/i,
  'justice minister': /justice|attorney general/i,
  'health minister': /health/i,
  'energy minister': /energy|petroleum/i,
  'trade minister': /trade|commerce/i,
  'speaker / opposition': /speaker|opposition/i,
};

console.log('PER-COUNTRY ROLE COVERAGE (of 195 countries)\n');
const missingByRole = {};
for (const [role, re] of Object.entries(REQUIRED)) {
  const have = countries.filter((c) => officesOf(c.iso2).some((o) => re.test(o)));
  missingByRole[role] = countries.filter((c) => !officesOf(c.iso2).some((o) => re.test(o)));
  const pct = Math.round((have.length / countries.length) * 100);
  const bar = '█'.repeat(Math.round(pct / 5)).padEnd(20, '·');
  console.log(`  ${role.padEnd(22)} ${bar} ${String(have.length).padStart(3)}/195  ${pct}%`);
}

console.log('\nCOUNTRIES WITH THE THINNEST COVERAGE');
const scored = countries
  .map((c) => ({ c, n: Object.values(REQUIRED).filter((re) => officesOf(c.iso2).some((o) => re.test(o))).length }))
  .sort((a, b) => a.n - b.n);
for (const { c, n } of scored.slice(0, 10)) {
  console.log(`  ${String(n).padStart(2)}/12 roles  ${c.name}`);
}

console.log('\nCOUNTRY DATA COMPLETENESS');
const field = (fn, label) => {
  const n = countries.filter(fn).length;
  console.log(`  ${label.padEnd(24)} ${String(n).padStart(3)}/195  ${Math.round((n / 195) * 100)}%`);
};
field((c) => c.capital !== '—', 'capital');
field((c) => c.currency !== '—', 'currency');
field((c) => c.official_language !== '—', 'official language');
field((c) => c.indicators?.gdp, 'GDP');
field((c) => c.indicators?.population, 'population');
field((c) => c.indicators?.inflation, 'inflation');
field((c) => c.indicators?.unemployment, 'unemployment');
field((c) => c.indicators?.gdpSeries?.length, 'GDP time series');
field((c) => c.leaders?.length, 'leadership linked');

console.log('\nENTITY TYPES THE PLAN NAMES');
const has = (label, n, target) =>
  console.log(`  ${label.padEnd(30)} ${String(n).padStart(4)}${target ? ` / ~${target}` : ''}`);
has('People', people.length + 1);
has('Countries', countries.length, 195);
has('International organizations', new Set(people.filter((p) => p.category === 'International Organizations').map((p) => p.positions[0].jurisdiction)).size, '60-80 officials');
has('Organization pages (own entity)', 0, 'EU, AU, ASEAN, BRICS, OPEC…');
has('Topic pages (own entity)', 0, 'energy, sanctions, trade…');

console.log('\nBIGGEST REMAINING GAPS');
const gaps = Object.entries(missingByRole)
  .map(([role, list]) => ({ role, missing: list.length }))
  .filter((g) => g.missing > 20)
  .sort((a, b) => b.missing - a.missing);
for (const g of gaps) console.log(`  ${String(g.missing).padStart(3)} countries lack a ${g.role}`);
