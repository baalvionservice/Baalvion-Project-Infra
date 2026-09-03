/**
 * Organisation entities — the third pillar the plan names alongside People and
 * Countries, of which none existed.
 *
 * These are the bodies themselves rather than the people running them: the UN,
 * IMF, World Bank, WTO, NATO, the EU institutions, and the regional blocs the
 * document lists (AU, ASEAN, SAARC, GCC, Arab League, Mercosur, BRICS, SCO,
 * APEC, OECD, OPEC, Commonwealth, Pacific Islands Forum).
 *
 * Membership is what makes an organisation page worth having — it is the edge
 * that connects a country to a bloc and back — so member states are read from
 * Wikidata (P527 has-part, P2670 has-parts-of-class, or the inverse P463
 * member-of) and matched to the country records we already hold.
 *
 * Writes src/data/organizations.json.
 * Usage: node scripts/ingest-organizations.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/organizations.json');
const DRY = process.argv.includes('--dry-run');
const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const TODAY = new Date().toISOString().slice(0, 10);
const NOW = new Date().toISOString();

/**
 * QID → [slug, short name, what kind of body it is].
 *
 * Every id here was re-resolved from the body's own name and checked against
 * the label Wikidata returns, because the previous list was scrambled and the
 * pages were published under whatever those ids happened to point at: the OPEC
 * page carried the World Trade Organization's id, the WTO page carried
 * "Paraguay at the 2008 Summer Olympics", and the Shanghai Cooperation
 * Organisation, Gulf Cooperation Council, Commonwealth, G20, Mercosur, IAEA and
 * ILO pages were titled "bicameral legislature", "British", "project",
 * "treaty", "Zemun", "contract" and "Charles University".
 *
 * Searching by name alone is not enough either — the first hit for "OPEC" is a
 * painting by Nicholas Gaetano, and the first for "Gulf Cooperation Council" is
 * a television production company. Each was confirmed to be an organisation
 * with a plausible membership before being written down.
 */
const ORGS = {
  Q1065: ['united-nations', 'UN', 'international organisation'],
  Q7164: ['world-bank', 'World Bank', 'development bank'],
  Q7804: ['international-monetary-fund', 'IMF', 'monetary institution'],
  Q7825: ['world-trade-organization', 'WTO', 'trade body'],
  Q7817: ['world-health-organization', 'WHO', 'UN agency'],
  Q7184: ['nato', 'NATO', 'military alliance'],
  Q458: ['european-union', 'EU', 'political and economic union'],
  Q8901: ['european-central-bank', 'ECB', 'central bank'],
  Q41550: ['oecd', 'OECD', 'economic organisation'],
  Q7795: ['opec', 'OPEC', 'commodity cartel'],
  Q7159: ['african-union', 'African Union', 'regional bloc'],
  Q7768: ['asean', 'ASEAN', 'regional bloc'],
  Q243630: ['brics', 'BRICS', 'intergovernmental grouping'],
  Q485207: ['shanghai-cooperation-organisation', 'SCO', 'regional bloc'],
  Q170481: ['apec', 'APEC', 'economic forum'],
  Q217172: ['gulf-cooperation-council', 'GCC', 'regional bloc'],
  Q7172: ['arab-league', 'Arab League', 'regional bloc'],
  Q4264: ['mercosur', 'Mercosur', 'trade bloc'],
  Q145700: ['saarc', 'SAARC', 'regional bloc'],
  Q7785: ['commonwealth-of-nations', 'Commonwealth', 'intergovernmental association'],
  Q757276: ['pacific-islands-forum', 'Pacific Islands Forum', 'regional bloc'],
  Q19771: ['g20', 'G20', 'intergovernmental forum'],
  Q1764511: ['g7', 'G7', 'intergovernmental forum'],
  Q309195: ['bank-for-international-settlements', 'BIS', 'central bank forum'],
  Q7809: ['unesco', 'UNESCO', 'UN agency'],
  Q82151: ['fao', 'FAO', 'UN agency'],
  Q740308: ['unicef', 'UNICEF', 'UN agency'],
  Q41984: ['iaea', 'IAEA', 'UN agency'],
  Q54129: ['international-labour-organization', 'ILO', 'UN agency'],
};

/**
 * Expected membership size per body, as a range.
 *
 * Wikidata's P527/P463 edges are uneven: the UN resolves to 193 and the African
 * Union to 54, both right, while OPEC came back with 152 members against an
 * actual 12 and SAARC with 53 against 8 — the graph walks through regional
 * groupings and observer relationships that are not membership. A count outside
 * its range is not trustworthy, so the membership list is dropped for that body
 * and the page simply does not claim one, rather than publishing a number that
 * is wrong by an order of magnitude.
 */
const EXPECTED_MEMBERS = {
  'united-nations': [180, 200],
  'world-bank': [150, 200],
  'international-monetary-fund': [150, 200],
  'world-trade-organization': [140, 175],
  'world-health-organization': [180, 200],
  nato: [28, 34],
  'european-union': [26, 28],
  'european-central-bank': [18, 22],
  oecd: [34, 40],
  opec: [10, 15],
  'african-union': [50, 56],
  asean: [10, 12],
  brics: [5, 12],
  'shanghai-cooperation-organisation': [8, 12],
  apec: [19, 23],
  'gulf-cooperation-council': [6, 6],
  'arab-league': [20, 24],
  mercosur: [4, 7],
  saarc: [7, 9],
  'commonwealth-of-nations': [50, 58],
  'pacific-islands-forum': [14, 20],
  g20: [19, 22],
  g7: [7, 8],
  'bank-for-international-settlements': [55, 70],
  unesco: [180, 200],
  fao: [180, 200],
  unicef: [180, 200],
  iaea: [170, 185],
  'international-labour-organization': [180, 195],
};

async function sparql(query, attempts = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch('https://query.wikidata.org/sparql', {
        method: 'POST',
        headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
        body: new URLSearchParams({ query }),
      });
      if (!res.ok) throw new Error(`SPARQL ${res.status}`);
      // eslint-disable-next-line no-control-regex
      return JSON.parse((await res.text()).replace(/[\u0000-\u001f]/g, ' ')).results.bindings;
    } catch (e) {
      if (i >= attempts) throw e;
      console.warn(`  ${e.message} — retry ${i} in ${3 * i}s`);
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
  }
}

const v = (row, k) => row[k]?.value;
const named = (s) => s && !/^Q\d+$/.test(s);
const joinList = (a) => (a.length <= 1 ? a[0] ?? '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

const countries = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/countries/countries.json'), 'utf8'));
const people = ['generated.json', 'institutions.json', 'business.json', 'factbook.json', 'ministers.json', 'parliament.json']
  .filter((f) => fs.existsSync(path.join(ROOT, 'src/data/people', f)))
  .flatMap((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/people', f), 'utf8')));

const VALUES = Object.keys(ORGS).map((q) => `wd:${q}`).join(' ');

async function main() {
  console.log('querying organisations…');
  const facts = await sparql(`
    SELECT ?org ?orgLabel ?inception ?hqLabel ?websiteLabel ?website WHERE {
      VALUES ?org { ${VALUES} }
      OPTIONAL { ?org wdt:P571 ?inception }
      OPTIONAL { ?org wdt:P159 ?hq }
      OPTIONAL { ?org wdt:P856 ?website }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
    }`);

  // Membership from either direction — modelling is inconsistent between bodies.
  const members = await sparql(`
    SELECT ?org ?memberLabel ?iso WHERE {
      VALUES ?org { ${VALUES} }
      { ?org wdt:P527 ?member } UNION { ?member wdt:P463 ?org }
      ?member wdt:P31 wd:Q3624078 .
      OPTIONAL { ?member wdt:P297 ?iso }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
    }`);
  console.log(`  fact rows ${facts.length}, membership rows ${members.length}`);

  const byQid = new Map();
  for (const r of facts) {
    const qid = v(r, 'org').split('/').pop();
    if (!ORGS[qid] || byQid.has(qid)) continue;
    byQid.set(qid, {
      qid,
      name: named(v(r, 'orgLabel')) ? v(r, 'orgLabel') : ORGS[qid][1],
      inception: v(r, 'inception')?.slice(0, 4),
      hq: named(v(r, 'hqLabel')) ? v(r, 'hqLabel') : undefined,
      website: v(r, 'website'),
      members: new Set(),
    });
  }
  const isoByName = new Map(countries.map((c) => [c.name.toLowerCase(), c]));
  for (const r of members) {
    const qid = v(r, 'org').split('/').pop();
    const entry = byQid.get(qid);
    const label = v(r, 'memberLabel');
    if (!entry || !named(label)) continue;
    const iso = v(r, 'iso');
    const country = countries.find((c) => c.iso2 === iso) ?? isoByName.get(label.toLowerCase());
    if (country) entry.members.add(country.slug);
  }

  const records = [];
  for (const [qid, [slug, short, kind]] of Object.entries(ORGS)) {
    const e = byQid.get(qid);
    if (!e) { console.warn(`  no data for ${slug}`); continue; }
    // Only keep a membership list whose size is plausible for this body.
    const range = EXPECTED_MEMBERS[slug];
    const rawCount = e.members.size;
    const plausible = !range || (rawCount >= range[0] && rawCount <= range[1]);
    if (!plausible && rawCount > 0) {
      console.warn(`  ${short}: ${rawCount} members is outside the expected ${range[0]}-${range[1]} — membership dropped`);
    }
    const memberSlugs = plausible ? [...e.members] : [];
    const memberNames = memberSlugs
      .map((s) => countries.find((c) => c.slug === s)?.name)
      .filter(Boolean)
      .sort();

    // Officials we already hold for this body, so the page links to them.
    const officials = people
      .filter((p) => p.positions?.some((x) => !x.end && new RegExp(`\\b${short}\\b|${e.name}`, 'i').test(x.jurisdiction ?? '')))
      .map((p) => ({ name: p.name, slug: p.slug, office: p.positions.find((x) => !x.end).office }))
      .slice(0, 6);

    const overview = [];
    overview.push(
      `${e.name} is ${/^[aeiou]/i.test(kind) ? 'an' : 'a'} ${kind}${e.inception ? ` established in ${e.inception}` : ''}${e.hq ? `, headquartered in ${e.hq}` : ''}.`,
    );
    if (memberNames.length) {
      overview.push(
        `Imperialpedia holds country profiles for ${memberNames.length} of its member states. Membership is what makes this page useful: it is the link between a bloc's decisions and the economies that carry them.`,
      );
    } else {
      overview.push(
        `Member states are not listed here. The membership data available for this body did not survive a plausibility check against its known size, and an incorrect member list would be worse than none.`,
      );
    }
    if (officials.length) {
      overview.push(
        `Leadership currently on file: ${joinList(officials.map((o) => `${o.name} (${o.office})`))}.`,
      );
    }
    overview.push(
      `Figures and offices referenced here come from the same sourced records as the rest of the knowledge layer, each carrying the date it was verified. Where a fact is not on file it is left out rather than estimated.`,
    );

    records.push({
      id: `organization-${slug}`,
      name: e.name,
      slug,
      type: 'organization',
      kind,
      shortName: short,
      description: `${e.name} — ${kind}${e.inception ? `, founded ${e.inception}` : ''}.`,
      ...(e.inception ? { inception: e.inception } : {}),
      ...(e.hq ? { headquarters: e.hq } : {}),
      ...(e.website ? { website: e.website } : {}),
      wikidataId: qid,
      memberCountries: memberSlugs.sort(),
      officials,
      overview,
      sources: [
        ...(e.website ? [{ tier: 1, label: `${e.name} — official website`, url: e.website, retrieved: TODAY }] : []),
        { tier: 3, label: `Wikidata ${qid} — founding, headquarters, membership`, url: `https://www.wikidata.org/wiki/${qid}`, retrieved: TODAY },
      ],
      lastVerified: TODAY,
      verifiedBy: 'Automated sync — Wikidata (unreviewed)',
      created_at: NOW,
      updated_at: NOW,
    });
  }

  records.sort((a, b) => a.name.localeCompare(b.name));
  if (!DRY) fs.writeFileSync(OUT, JSON.stringify(records, null, 1));

  console.log('\nresult:');
  console.log(`  organisations written : ${records.length}${DRY ? ' (dry run)' : ''}`);
  console.log(`  with members on file  : ${records.filter((r) => r.memberCountries.length).length}`);
  console.log(`  with linked officials : ${records.filter((r) => r.officials.length).length}`);
  for (const r of records) {
    console.log(`    ${r.shortName.padEnd(22)} ${String(r.memberCountries.length).padStart(3)} members  ${r.officials.length} officials`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
