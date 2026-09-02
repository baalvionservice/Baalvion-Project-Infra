/**
 * Country ingestion — Phase 1 of the knowledge-graph plan.
 *
 * Wikidata supplies identity and institutions (capital, currency, official
 * language, region, ISO codes); the World Bank supplies economics, already
 * fetched by scripts/ingest-country-indicators.mjs with a vintage year on every
 * figure. Leadership is joined from the people records rather than re-queried,
 * so a country page and its leaders' pages can never disagree.
 *
 * Writes src/data/countries.json in the CountryEntity shape the existing
 * /countries/[slug] route already loads.
 *
 * Usage: node scripts/ingest-countries.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Path matters: loaders.ts imports '@/data/countries/countries.json'.
const OUT = path.join(ROOT, 'src/data/countries/countries.json');
const INDICATORS = path.join(ROOT, 'src/data/countries/indicators.json');
/**
 * Every sync, not just the national-leader one. Reading generated.json alone
 * left a country's central bank governor, ministers and legislative leadership
 * off its own page whenever they came from one of the other syncs.
 */
const SYNC_FILES = [
  'generated.json', 'institutions.json', 'business.json', 'central-banks.json',
  'ministers.json', 'parliament.json', 'factbook.json',
];
const CURATED_DIR = path.join(ROOT, 'src/data/people');
const DRY = process.argv.includes('--dry-run');

const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const NOW = new Date().toISOString();

async function sparql(query, attempts = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch('https://query.wikidata.org/sparql', {
        method: 'POST',
        headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
        body: new URLSearchParams({ query }),
      });
      if (!res.ok) throw new Error(`SPARQL ${res.status}`);
      return (await res.json()).results.bindings;
    } catch (e) {
      if (i >= attempts) throw e;
      console.warn(`  ${e.message} — retry ${i} in ${3 * i}s`);
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
  }
}

const v = (row, k) => row[k]?.value;

function slugify(name) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’.]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

const QUERY = `
SELECT ?c ?cLabel ?iso ?iso3 ?capitalLabel ?currencyLabel ?langLabel ?continentLabel ?inception WHERE {
  ?c wdt:P31 wd:Q3624078 .
  FILTER NOT EXISTS { ?c wdt:P31 wd:Q3024240 }
  ?c wdt:P297 ?iso .
  OPTIONAL { ?c wdt:P298 ?iso3 }
  OPTIONAL { ?c wdt:P36 ?capital }
  OPTIONAL { ?c wdt:P38 ?currency }
  OPTIONAL { ?c wdt:P37 ?lang }
  OPTIONAL { ?c wdt:P30 ?continent }
  OPTIONAL { ?c wdt:P571 ?inception }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`;

const usd = (n) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(n);
const num = (n) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n);
const joinList = (a) => (a.length <= 1 ? a[0] ?? '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/**
 * Overview prose, assembled from the fields actually present. A country with
 * sparse data gets a shorter overview rather than a padded one.
 */
function composeOverview(c, ind, leaders) {
  const seed = [...c.slug].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const pick = (n, arr) => arr[(seed + n) % arr.length];
  const out = [];

  const identity = [];
  if (c.capital) identity.push(`the capital is ${c.capital}`);
  if (c.currency) identity.push(`the currency is the ${c.currency}`);
  if (c.official_language) identity.push(`the official language is ${c.official_language}`);
  out.push(
    identity.length
      ? pick(0, [
          `${c.name} is a sovereign state in ${c.region}. ${joinList(identity).replace(/^./, (ch) => ch.toUpperCase())}.`,
          `${c.name} is a sovereign state in ${c.region}, where ${joinList(identity)}.`,
        ])
      : `${c.name} is a sovereign state in ${c.region}.`,
  );

  const econ = [];
  if (ind?.gdp) econ.push(`an economy of ${usd(ind.gdp.value)} in ${ind.gdp.year}`);
  if (ind?.population) econ.push(`a population of ${num(ind.population.value)} (${ind.population.year})`);
  if (ind?.gdpPerCapita) econ.push(`GDP per capita of ${usd(ind.gdpPerCapita.value)} (${ind.gdpPerCapita.year})`);
  if (econ.length) {
    out.push(
      pick(1, [
        `World Bank figures record ${joinList(econ)}.`,
        `On World Bank data the country has ${joinList(econ)}.`,
      ]),
    );
  }

  const trend = [];
  if (ind?.gdpGrowth) {
    trend.push(`output ${ind.gdpGrowth.value < 0 ? 'contracted' : 'grew'} ${Math.abs(ind.gdpGrowth.value).toFixed(1)}% in ${ind.gdpGrowth.year}`);
  }
  if (ind?.inflation) trend.push(`consumer price inflation ran at ${ind.inflation.value.toFixed(1)}% in ${ind.inflation.year}`);
  if (trend.length) out.push(`${joinList(trend).replace(/^./, (ch) => ch.toUpperCase())}. Each figure is the latest available year in its World Bank series rather than a live reading.`);

  const political = leaders.filter((l) => l.officeType !== 'central-bank');
  if (political.length) {
    const described = political.map((l) => `${l.name} (${l.office})`);
    out.push(`Imperialpedia holds leadership profiles for ${c.name}: ${joinList(described)}. Each records the office, the dates it has been held, and the sources those dates come from.`);
  }

  return out;
}

async function main() {
  console.log('querying Wikidata for country facts…');
  const rows = await sparql(QUERY);

  const byIso = new Map();
  for (const r of rows) {
    const iso = v(r, 'iso');
    const name = v(r, 'cLabel');
    if (!iso || !name || /^Q\d+$/.test(name)) continue;
    const existing = byIso.get(iso) ?? {
      name,
      iso2: iso,
      iso3: v(r, 'iso3'),
      capital: undefined,
      currency: undefined,
      official_language: undefined,
      region: undefined,
    };
    const set = (key, val) => {
      if (!existing[key] && val && !/^Q\d+$/.test(val)) existing[key] = val;
    };
    set('capital', v(r, 'capitalLabel'));
    set('currency', v(r, 'currencyLabel'));
    set('official_language', v(r, 'langLabel'));
    set('region', v(r, 'continentLabel'));
    set('iso3', v(r, 'iso3'));
    byIso.set(iso, existing);
  }
  console.log(`  countries with an ISO code and label: ${byIso.size}`);

  const indicators = JSON.parse(fs.readFileSync(INDICATORS, 'utf8'));
  // Curated profiles live as individual files beside generated.json and must be
  // joined too — otherwise a country's most prominent leader can be missing
  // from its own page precisely because someone wrote it up by hand.
  const curated = fs
    .readdirSync(CURATED_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(CURATED_DIR, f), 'utf8')))
    .filter((parsed) => !Array.isArray(parsed));
  const synced = SYNC_FILES.flatMap((f) => {
    const full = path.join(CURATED_DIR, f);
    return fs.existsSync(full) ? JSON.parse(fs.readFileSync(full, 'utf8')) : [];
  });
  const people = [...curated, ...synced];

  // Leadership joined from the people set, so the two can never disagree.
  const leadersByIso = new Map();
  for (const p of people) {
    const pos = p.positions?.[0];
    if (!pos?.iso2) continue;
    // A country's own page should lead with the office that runs the government.
    if (!leadersByIso.has(pos.iso2)) leadersByIso.set(pos.iso2, []);
    leadersByIso.get(pos.iso2).push({
      name: p.name,
      slug: p.slug,
      office: pos.office,
      officeType: pos.officeType,
      ...(pos.start ? { start: pos.start } : {}),
      ...(p.photo ? { photo: p.photo.src } : {}),
    });
  }

  const records = [];
  const usedSlugs = new Set();
  for (const [iso, c] of byIso) {
    let slug = slugify(c.name);
    if (usedSlugs.has(slug)) slug = `${slug}-${iso.toLowerCase()}`;
    usedSlugs.add(slug);

    const ind = indicators[iso];
    const RANK = { 'head-of-government': 0, 'head-of-state': 1, 'central-bank': 2 };
    const leaders = (leadersByIso.get(iso) ?? [])
      .sort((a, b) => (RANK[a.officeType] ?? 3) - (RANK[b.officeType] ?? 3))
      .slice(0, 6);
    const entity = {
      id: `country-${slug}`,
      name: c.name,
      slug,
      type: 'country',
      category: c.region ?? 'World',
      description: `${c.name} — economy, leadership, currency and key indicators.`,
      tags: [iso.toLowerCase(), c.iso3?.toLowerCase(), slugify(c.region ?? '')].filter(Boolean),
      capital: c.capital ?? '—',
      region: c.region ?? 'World',
      population: ind?.population?.value ? Math.round(ind.population.value) : 0,
      gdp: ind?.gdp?.value ? usd(ind.gdp.value) : '—',
      currency: c.currency ?? '—',
      official_language: c.official_language ?? '—',
      industries: [],
      technologies: [],
      iso2: iso,
      ...(c.iso3 ? { iso3: c.iso3 } : {}),
      ...(ind ? { indicators: ind } : {}),
      ...(leaders.length ? { leaders } : {}),
      editorialOverview: composeOverview({ ...c, slug, region: c.region ?? 'the world' }, ind, leaders).join('\n\n'),
      created_at: NOW,
      updated_at: NOW,
    };
    records.push(entity);
  }

  records.sort((a, b) => a.name.localeCompare(b.name));
  if (!DRY) fs.writeFileSync(OUT, JSON.stringify(records, null, 1));

  console.log(`\nresult:`);
  console.log(`  countries written : ${records.length}${DRY ? ' (dry run)' : ''}`);
  console.log(`  with capital      : ${records.filter((r) => r.capital !== '—').length}`);
  console.log(`  with currency     : ${records.filter((r) => r.currency !== '—').length}`);
  console.log(`  with GDP          : ${records.filter((r) => r.gdp !== '—').length}`);
  console.log(`  with population   : ${records.filter((r) => r.population > 0).length}`);
  console.log(`  with leaders      : ${records.filter((r) => r.leaders?.length).length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
