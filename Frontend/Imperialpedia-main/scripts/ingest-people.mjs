/**
 * People ingestion — Phase 2 (world leaders) + central bank governors.
 *
 * Pulls current heads of state (P35), heads of government (P6) and central
 * bank chiefs (P1304 → P488) for sovereign states from Wikidata, resolves each
 * portrait's licence via the Commons API, downloads usable portraits, and
 * writes structured PersonEntity records to src/data/people/generated.json.
 *
 * Level B records by design: strictly structured facts (office, dates, party,
 * birth data, sources) with a short factual summary composed from those fields
 * — no editorial prose is generated here. Curated profiles (src/data/people/
 * curated slugs listed in people.ts) always win over generated ones.
 *
 * Honesty rules enforced here rather than trusted to reviewers:
 *  - people with a recorded date of death are excluded (a "current" office
 *    statement on a dead person is stale data, not a fact);
 *  - portraits ship only under licences that permit commercial reuse, and the
 *    licence/author/source travel with the record;
 *  - verifiedBy says this was an automated sync, not a human review.
 *
 * Usage: node scripts/ingest-people.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_JSON = path.join(ROOT, 'src/data/people/generated.json');
const PHOTO_DIR = path.join(ROOT, 'public/people');
const DRY = process.argv.includes('--dry-run');

const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const TODAY = new Date().toISOString().slice(0, 10);
const NOW = new Date().toISOString();
const NEXT_REVIEW = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);

/** Curated slugs are hand-written and must never be overwritten by the sync. */
const CURATED_SLUGS = new Set(['narendra-modi']);

/** Licences that permit commercial reuse with attribution. Everything else is dropped. */
const LICENCE_OK = /public domain|pdm|cc0|^cc by(?!-nc)|godl|^attribution$|no restrictions/i;

// ---------------------------------------------------------------------------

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
      const wait = 3000 * i;
      console.warn(`  ${e.message} — retry ${i}/${attempts - 1} in ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

const v = (row, key) => row[key]?.value;
const dateOf = (row, key) => {
  const raw = v(row, key);
  if (!raw) return undefined;
  const d = raw.slice(0, 10);
  // Wikidata year-precision dates serialise as -01-01; keep them, they are real.
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined;
};

function slugify(name) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’.]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

// Shared clauses: sovereign states only, no former states, officeholder alive
// and the position statement not ended.
const LEADER_QUERY = (prop, officeProp, officeFallbackKind) => `
SELECT ?person ?personLabel ?dob ?birthPlaceLabel ?partyLabel ?image ?website
       ?start ?countryLabel ?iso ?officeLabel WHERE {
  ?country wdt:P31 wd:Q3624078 .
  FILTER NOT EXISTS { ?country wdt:P31 wd:Q3024240 }
  ?country wdt:P297 ?iso .
  ?country wdt:${prop} ?person .
  ?country p:${prop} ?st .
  ?st ps:${prop} ?person .
  FILTER NOT EXISTS { ?st pq:P582 ?end }
  FILTER NOT EXISTS { ?person wdt:P570 ?dod }
  OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?person wdt:P569 ?dob }
  OPTIONAL { ?person wdt:P19 ?birthPlace }
  OPTIONAL { ?person wdt:P102 ?party }
  OPTIONAL { ?person wdt:P18 ?image }
  OPTIONAL { ?person wdt:P856 ?website }
  OPTIONAL { ?country wdt:${officeProp} ?office }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`;

const CENTRAL_BANK_QUERY = `
SELECT ?person ?personLabel ?dob ?birthPlaceLabel ?image ?website ?start
       ?countryLabel ?iso ?bankLabel ?officeLabel WHERE {
  ?country wdt:P31 wd:Q3624078 .
  FILTER NOT EXISTS { ?country wdt:P31 wd:Q3024240 }
  ?country wdt:P297 ?iso .
  ?country wdt:P1304 ?bank .
  ?bank wdt:P488 ?person .
  ?bank p:P488 ?st .
  ?st ps:P488 ?person .
  FILTER NOT EXISTS { ?st pq:P582 ?end }
  FILTER NOT EXISTS { ?person wdt:P570 ?dod }
  OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?person wdt:P569 ?dob }
  OPTIONAL { ?person wdt:P19 ?birthPlace }
  OPTIONAL { ?person wdt:P18 ?image }
  OPTIONAL { ?person wdt:P856 ?website }
  OPTIONAL { ?bank wdt:P2388 ?office }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`;

// ---------------------------------------------------------------------------

function collect(rows, kind) {
  const out = [];
  for (const row of rows) {
    const qid = v(row, 'person').split('/').pop();
    const name = v(row, 'personLabel');
    if (!name || /^Q\d+$/.test(name)) continue; // no usable English label
    const country = v(row, 'countryLabel');
    const bank = v(row, 'bankLabel');
    const officeLabel = v(row, 'officeLabel');
    let office, officeType;
    if (kind === 'hos') {
      office = officeLabel && !/^Q\d+$/.test(officeLabel) ? officeLabel : `Head of State of ${country}`;
      officeType = 'head-of-state';
    } else if (kind === 'hog') {
      office = officeLabel && !/^Q\d+$/.test(officeLabel) ? officeLabel : `Head of Government of ${country}`;
      officeType = 'head-of-government';
    } else {
      office = officeLabel && !/^Q\d+$/.test(officeLabel) ? officeLabel : `Head of ${bank ?? 'the central bank'}`;
      officeType = 'central-bank';
    }
    out.push({
      qid,
      name,
      dob: dateOf(row, 'dob'),
      birthPlace: v(row, 'birthPlaceLabel'),
      party: kind === 'cb' ? undefined : v(row, 'partyLabel'),
      image: v(row, 'image'),
      website: v(row, 'website'),
      position: {
        office,
        officeType,
        jurisdiction: kind === 'cb' && bank ? `${bank}, ${country}` : country,
        iso2: v(row, 'iso'),
        start: dateOf(row, 'start'),
        ...(kind !== 'cb' && v(row, 'partyLabel') ? { party: v(row, 'partyLabel') } : {}),
      },
    });
  }
  return out;
}

/** Merge rows into one record per person; a president who is both HoS and HoG gets both positions. */
function mergeByPerson(rows) {
  const people = new Map();
  for (const r of rows) {
    const existing = people.get(r.qid);
    if (!existing) {
      people.set(r.qid, { ...r, positions: [r.position] });
      continue;
    }
    const dup = existing.positions.some(
      (p) => p.office === r.position.office && p.iso2 === r.position.iso2,
    );
    if (!dup) existing.positions.push(r.position);
    // Fill gaps from whichever row happens to carry the data.
    for (const key of ['dob', 'birthPlace', 'party', 'image', 'website']) {
      if (!existing[key] && r[key]) existing[key] = r[key];
    }
  }
  return [...people.values()];
}

// ---------------------------------------------------------------------------

/** Commons extmetadata in batches of 50 titles. */
async function fetchLicences(files) {
  const meta = new Map();
  for (let i = 0; i < files.length; i += 50) {
    const batch = files.slice(i, i + 50);
    const titles = batch.map((f) => 'File:' + f).join('|');
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo' +
      '&iiprop=extmetadata|url&iiurlwidth=640&titles=' + encodeURIComponent(titles);
    try {
      const res = await fetch(url, { headers: UA });
      const json = await res.json();
      const normalized = json.query?.normalized ?? [];
      const denorm = new Map(normalized.map((n) => [n.to, n.from]));
      for (const page of Object.values(json.query?.pages ?? {})) {
        const ii = page.imageinfo?.[0];
        if (!ii) continue;
        const clean = (s) => (s ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const title = denorm.get(page.title) ?? page.title;
        meta.set(title.replace(/^File:/, ''), {
          licence: clean(ii.extmetadata?.LicenseShortName?.value),
          author: clean(ii.extmetadata?.Artist?.value) || 'Unknown',
          sourceUrl: ii.descriptionurl,
          thumbUrl: ii.thumburl,
          width: ii.thumbwidth,
          height: ii.thumbheight,
        });
      }
    } catch (e) {
      console.warn(`  licence batch ${i / 50} failed: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return meta;
}

async function downloadPhoto(thumbUrl, dest) {
  const res = await fetch(thumbUrl, { headers: UA });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 2 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    // not a JPEG — PNG portraits come through with their own magic; accept PNG too
    const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50;
    if (!isPng) throw new Error('not an image payload');
  }
  fs.writeFileSync(dest, buf);
  return buf.length;
}

// ---------------------------------------------------------------------------

function composeSummary(p, primary) {
  const year = primary.start ? new Date(primary.start).getFullYear() : undefined;
  const since = primary.start ? ` since ${year}` : '';
  return `${primary.office}${since}.`;
}

function composeBiography(p, primary) {
  const out = [];
  const startFmt = primary.start
    ? new Date(primary.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : undefined;
  out.push(
    startFmt
      ? `${p.name} has held the office of ${primary.office} since ${startFmt}.`
      : `${p.name} currently holds the office of ${primary.office}.`,
  );
  const extras = p.positions.filter((pos) => pos !== primary);
  if (extras.length) {
    out.push(`${p.name} also holds the office of ${extras.map((e) => e.office).join(' and of ')}.`);
  }
  const facts = [];
  if (p.dob) {
    const dobFmt = new Date(p.dob).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    facts.push(p.birthPlace ? `born on ${dobFmt} in ${p.birthPlace}` : `born on ${dobFmt}`);
  }
  if (p.party) facts.push(`a member of ${p.party}`);
  if (facts.length) {
    out.push(`${p.name.split(' ')[0]} was ${facts.join(', and is ')}.`);
  }
  return out;
}

const PRIORITY = { 'head-of-state': 0, 'head-of-government': 1, 'central-bank': 2 };

async function main() {
  console.log('querying Wikidata…');
  const [hos, hog, cb] = [
    collect(await sparql(LEADER_QUERY('P35', 'P1906')), 'hos'),
    collect(await sparql(LEADER_QUERY('P6', 'P1313')), 'hog'),
    collect(await sparql(CENTRAL_BANK_QUERY), 'cb'),
  ];
  console.log(`  rows: heads of state ${hos.length}, heads of government ${hog.length}, central banks ${cb.length}`);

  const merged = mergeByPerson([...hos, ...hog, ...cb]);
  console.log(`  distinct people: ${merged.length}`);

  // Slugs, with country suffix on collision.
  const slugCount = new Map();
  for (const p of merged) p.slug = slugify(p.name);
  for (const p of merged) slugCount.set(p.slug, (slugCount.get(p.slug) ?? 0) + 1);
  for (const p of merged) {
    if (slugCount.get(p.slug) > 1) {
      p.slug = slugify(`${p.name} ${p.positions[0].jurisdiction}`);
    }
  }

  // Photo licences.
  const files = [...new Set(
    merged
      .filter((p) => p.image && !CURATED_SLUGS.has(p.slug))
      .map((p) => decodeURIComponent(p.image.split('/Special:FilePath/')[1] ?? '').replace(/_/g, ' '))
      .filter(Boolean),
  )];
  console.log(`checking licences for ${files.length} portraits…`);
  const licences = await fetchLicences(files);

  fs.mkdirSync(PHOTO_DIR, { recursive: true });
  let downloaded = 0, skippedLicence = 0, noPhoto = 0, failed = 0;
  const records = [];

  for (const p of merged) {
    if (CURATED_SLUGS.has(p.slug)) continue; // curated record wins entirely

    p.positions.sort((a, b) => PRIORITY[a.officeType] - PRIORITY[b.officeType]);
    const primary = p.positions[0];
    const category = primary.officeType === 'central-bank' ? 'Central Banks' : 'World Leaders';

    let photo;
    const file = p.image
      ? decodeURIComponent(p.image.split('/Special:FilePath/')[1] ?? '').replace(/_/g, ' ')
      : undefined;
    const meta = file ? licences.get(file) : undefined;
    if (!file) noPhoto++;
    else if (!meta || !LICENCE_OK.test(meta.licence)) skippedLicence++;
    else {
      const dest = path.join(PHOTO_DIR, `${p.slug}.jpg`);
      try {
        if (!DRY) {
          if (!fs.existsSync(dest)) {
            await downloadPhoto(meta.thumbUrl, dest);
            await new Promise((r) => setTimeout(r, 200));
          }
          downloaded++;
        }
        photo = {
          src: `/people/${p.slug}.jpg`,
          width: meta.width,
          height: meta.height,
          alt: `Portrait of ${p.name}, ${primary.office}`,
          licence: meta.licence,
          author: meta.author,
          sourceUrl: meta.sourceUrl,
        };
      } catch (e) {
        failed++;
      }
    }

    const sources = [
      ...(p.website ? [{ tier: 1, label: `${p.name} — official website`, url: p.website, retrieved: TODAY }] : []),
      { tier: 3, label: `Wikidata ${p.qid} — office, dates${p.party ? ', party affiliation' : ''}`, url: `https://www.wikidata.org/wiki/${p.qid}`, retrieved: TODAY },
      ...(photo ? [{ tier: 3, label: 'Wikimedia Commons — portrait file and licence terms', url: photo.sourceUrl, retrieved: TODAY }] : []),
    ];

    records.push({
      id: `person-${p.slug}`,
      name: p.name,
      fullName: p.name,
      slug: p.slug,
      type: 'person',
      category,
      description: composeSummary(p, primary),
      tags: [primary.iso2?.toLowerCase(), category === 'Central Banks' ? 'central-banks' : 'world-leaders'].filter(Boolean),
      wikidataId: p.qid,
      ...(p.dob ? { birthDate: p.dob } : {}),
      ...(p.birthPlace && !/^Q\d+$/.test(p.birthPlace) ? { birthPlace: p.birthPlace } : {}),
      ...(p.party && !/^Q\d+$/.test(p.party) ? { party: p.party } : {}),
      ...(p.website ? { officialWebsite: p.website } : {}),
      country: primary.jurisdiction.split(', ').pop(),
      ...(photo ? { photo } : {}),
      positions: p.positions,
      biography: composeBiography(p, primary),
      sources,
      lastVerified: TODAY,
      verifiedBy: 'Automated sync — Wikidata (unreviewed)',
      nextReview: NEXT_REVIEW,
      reviewIntervalDays: 7,
      created_at: NOW,
      updated_at: NOW,
    });
  }

  records.sort((a, b) => a.slug.localeCompare(b.slug));
  if (!DRY) fs.writeFileSync(OUT_JSON, JSON.stringify(records, null, 1));

  console.log('\nresult:');
  console.log(`  records written : ${records.length}${DRY ? ' (dry run — nothing saved)' : ''}`);
  console.log(`  with portrait   : ${records.filter((r) => r.photo).length} (downloaded ${downloaded}, licence-excluded ${skippedLicence}, none on record ${noPhoto}, failed ${failed})`);
  console.log(`  world leaders   : ${records.filter((r) => r.category === 'World Leaders').length}`);
  console.log(`  central banks   : ${records.filter((r) => r.category === 'Central Banks').length}`);
  console.log(`  with start date : ${records.filter((r) => r.positions[0].start).length}`);
  console.log(`  with birth date : ${records.filter((r) => r.birthDate).length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
