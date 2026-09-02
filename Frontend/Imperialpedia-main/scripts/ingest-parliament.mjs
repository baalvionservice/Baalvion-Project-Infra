/**
 * Parliament and institution deputies — the two phases left thin.
 *
 * Phase 3-4 required the office record and the person record to agree, which is
 * safe but reached only 32 of 195 countries for foreign minister and 22 for
 * finance. Relaxing to the person's record alone is not an option: it returns
 * 11,731 rows for ten countries with departed holders still listed.
 *
 * The usable signal is recency. A statement carrying a start date inside the
 * last few years was maintained by somebody recently — 1,008 such ministers
 * exist across 142 countries — and that is evidence the raw set lacks.
 *
 * Two further checks make it safe:
 *  - supersession: if the same office has another holder who started later, the
 *    earlier claim was simply never closed, so it is dropped. This catches the
 *    "left without an end date" case without needing to know they left.
 *  - allowlist: only the portfolios the plan names, never shadow briefs,
 *    committee chairs, deputies or acting appointments.
 *
 * Writes src/data/people/parliament.json.
 * Usage: node scripts/ingest-ministers.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/people/parliament.json');
const PHOTO_DIR = path.join(ROOT, 'public/people');
const DRY = process.argv.includes('--dry-run');

const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const TODAY = new Date().toISOString().slice(0, 10);
const NOW = new Date().toISOString();
const REVIEW_DAYS = 7;
const NEXT_REVIEW = new Date(Date.now() + REVIEW_DAYS * 86400_000).toISOString().slice(0, 10);
const LICENCE_OK = /public domain|pdm|cc0|^cc by(?!-nc)|godl|^attribution$|no restrictions/i;

/**
 * Legislative offices run to the parliamentary term, so a speaker elected in
 * 2020 is routinely still serving — the 2022 cutoff used for ministers excludes
 * most of them. Widened to one full term, with the supersession check below
 * still dropping any office where a later holder is recorded.
 */
const MAINTAINED_SINCE = '2019-01-01';

const PORTFOLIOS = [
  [/\bspeaker\b/i, 'Speaker'],
  [/president of the (national assembly|senate|parliament|chamber|house)/i, 'Presiding officer'],
  [/leader of the opposition|opposition leader/i, 'Opposition leader'],
  [/majority leader|minority leader/i, 'Floor leader'],
  [/president of the (chamber of deputies|council of states)/i, 'Presiding officer'],
  [/chairman of the (parliament|national assembly)/i, 'Presiding officer'],
];
const NOT_AN_OFFICE =
  /\bshadow\b|committee|deputy speaker|vice[- ]president|acting\b|\bformer\b|candidate|municipal|regional|provincial|state\s+(senate|assembly)/i;

const portfolioOf = (label) => {
  if (NOT_AN_OFFICE.test(label)) return undefined;
  for (const [re, name] of PORTFOLIOS) if (re.test(label)) return name;
  return undefined;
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
const dateOf = (row, k) => {
  const d = v(row, k)?.slice(0, 10);
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined;
};
const slugify = (n) =>
  n.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’.]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
const named = (s) => s && !/^Q\d+$/.test(s);
const joinList = (a) => (a.length <= 1 ? a[0] ?? '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

const published = new Set();
for (const f of ['generated.json', 'institutions.json', 'business.json', 'factbook.json', 'ministers.json']) {
  const file = path.join(ROOT, 'src/data/people', f);
  if (!fs.existsSync(file)) continue;
  for (const r of JSON.parse(fs.readFileSync(file, 'utf8'))) {
    if (r.wikidataId) published.add(r.wikidataId);
    if (r.slug) published.add(r.slug);
  }
}
for (const f of fs.readdirSync(path.join(ROOT, 'src/data/people'))) {
  if (!f.endsWith('.json') || ['generated.json', 'institutions.json', 'business.json', 'factbook.json', 'ministers.json', 'parliament.json'].includes(f)) continue;
  const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/people', f), 'utf8'));
  if (r.wikidataId) published.add(r.wikidataId);
  if (r.slug) published.add(r.slug);
}

/**
 * Batched by country. The unbounded version 502s on the public endpoint — the
 * planner has to walk every position in the graph before filtering.
 */
const queryFor = (isoBatch) => `
SELECT ?p ?pLabel ?pos ?posLabel ?start ?iso ?cLabel ?dob ?birthPlaceLabel ?partyLabel ?image ?website ?citLabel WHERE {
  VALUES ?iso { ${isoBatch.map((i) => `"${i}"`).join(' ')} }
  ?c wdt:P297 ?iso ; wdt:P31 wd:Q3624078 .
  ?pos wdt:P1001 ?c .
  ?p p:P39 ?st . ?st ps:P39 ?pos .
  FILTER NOT EXISTS { ?st pq:P582 ?e }
  ?st pq:P580 ?start . FILTER(?start > "${MAINTAINED_SINCE}"^^xsd:dateTime)
  ?p wdt:P31 wd:Q5 . FILTER NOT EXISTS { ?p wdt:P570 ?d }
  OPTIONAL { ?p wdt:P569 ?dob } OPTIONAL { ?p wdt:P19 ?birthPlace }
  OPTIONAL { ?p wdt:P102 ?party } OPTIONAL { ?p wdt:P18 ?image }
  OPTIONAL { ?p wdt:P856 ?website } OPTIONAL { ?p wdt:P27 ?cit }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`;

const ALL_ISO = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/countries/countries.json'), 'utf8'))
  .map((c) => c.iso2)
  .filter(Boolean);

async function fetchLicences(files) {
  const meta = new Map();
  for (let i = 0; i < files.length; i += 40) {
    const titles = files.slice(i, i + 40).map((f) => 'File:' + f).join('|');
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo' +
      '&iiprop=extmetadata|url&iiurlwidth=640&titles=' + encodeURIComponent(titles);
    try {
      const j = await (await fetch(url, { headers: UA })).json();
      const denorm = new Map((j.query?.normalized ?? []).map((n) => [n.to, n.from]));
      for (const page of Object.values(j.query?.pages ?? {})) {
        const ii = page.imageinfo?.[0];
        if (!ii) continue;
        const clean = (s) => (s ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        meta.set((denorm.get(page.title) ?? page.title).replace(/^File:/, ''), {
          licence: clean(ii.extmetadata?.LicenseShortName?.value),
          author: clean(ii.extmetadata?.Artist?.value) || 'Unknown',
          sourceUrl: ii.descriptionurl,
          thumbUrl: ii.thumburl,
          width: ii.thumbwidth,
          height: ii.thumbheight,
        });
      }
    } catch (e) { console.warn(`  licence batch failed: ${e.message}`); }
    await new Promise((r) => setTimeout(r, 250));
  }
  return meta;
}

async function main() {
  console.log(`querying ministers with a start date after ${MAINTAINED_SINCE}…`);
  const rows = [];
  const BATCH = 12;
  for (let i = 0; i < ALL_ISO.length; i += BATCH) {
    const batch = ALL_ISO.slice(i, i + BATCH);
    process.stdout.write(`\r  ${Math.min(i + BATCH, ALL_ISO.length)}/${ALL_ISO.length} countries…`);
    try {
      rows.push(...(await sparql(queryFor(batch))));
    } catch (e) {
      console.warn(`\n  batch ${batch.join(',')} failed: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log(`\r  rows: ${rows.length} from ${ALL_ISO.length} countries`);

  // One claim per (office, person); keep the most recent start.
  const claims = new Map();
  for (const r of rows) {
    const office = v(r, 'posLabel');
    if (!named(office)) continue;
    const portfolio = portfolioOf(office);
    if (!portfolio) continue;
    const qid = v(r, 'p').split('/').pop();
    const posQid = v(r, 'pos').split('/').pop();
    const key = `${posQid}|${qid}`;
    const start = dateOf(r, 'start');
    if (!start) continue;
    const prev = claims.get(key);
    if (prev && prev.start >= start) continue;
    claims.set(key, {
      qid, posQid, office, portfolio, start,
      name: v(r, 'pLabel'),
      iso: v(r, 'iso'),
      country: v(r, 'cLabel'),
      dob: dateOf(r, 'dob'),
      birthPlace: v(r, 'birthPlaceLabel'),
      party: v(r, 'partyLabel'),
      citizenship: v(r, 'citLabel'),
      image: v(r, 'image'),
      website: v(r, 'website'),
    });
  }
  console.log(`  claims in tracked portfolios: ${claims.size}`);

  // Supersession: an office with a later-starting holder means this claim was
  // never closed. Drop it — that is a departure the source failed to record.
  const latestByOffice = new Map();
  for (const c of claims.values()) {
    const cur = latestByOffice.get(c.posQid);
    if (!cur || c.start > cur) latestByOffice.set(c.posQid, c.start);
  }
  let superseded = 0;
  const current = [...claims.values()].filter((c) => {
    if (c.start < latestByOffice.get(c.posQid)) { superseded++; return false; }
    return true;
  });
  console.log(`  after supersession check: ${current.length} (${superseded} dropped as replaced)`);

  const fresh = current.filter((c) => named(c.name) && !published.has(c.qid) && !published.has(slugify(c.name)));
  console.log(`  not already published: ${fresh.length}`);

  const files = [...new Set(
    fresh.filter((c) => c.image)
      .map((c) => decodeURIComponent(c.image.split('/Special:FilePath/')[1] ?? '').replace(/_/g, ' '))
      .filter(Boolean),
  )];
  console.log(`checking licences for ${files.length} portraits…`);
  const licences = await fetchLicences(files);

  fs.mkdirSync(PHOTO_DIR, { recursive: true });
  const records = [];
  const usedSlugs = new Set();
  let downloaded = 0, skipped = 0;
  const fmt = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  // Group by person: one record even when they hold several portfolios.
  const byPerson = new Map();
  for (const c of fresh) {
    if (!byPerson.has(c.qid)) byPerson.set(c.qid, []);
    byPerson.get(c.qid).push(c);
  }

  for (const [qid, held] of byPerson) {
    held.sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''));
    const h = held[0];
    const slug = slugify(h.name);
    if (usedSlugs.has(slug)) continue;
    usedSlugs.add(slug);

    let photo;
    const file = h.image
      ? decodeURIComponent(h.image.split('/Special:FilePath/')[1] ?? '').replace(/_/g, ' ')
      : undefined;
    const meta = file ? licences.get(file) : undefined;
    if (meta && LICENCE_OK.test(meta.licence)) {
      const dest = path.join(PHOTO_DIR, `${slug}.jpg`);
      try {
        if (!DRY && !fs.existsSync(dest)) {
          const res = await fetch(meta.thumbUrl, { headers: UA });
          if (!res.ok) throw new Error(String(res.status));
          fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
          await new Promise((r) => setTimeout(r, 180));
        }
        downloaded++;
        photo = {
          src: `/people/${slug}.jpg`, width: meta.width, height: meta.height,
          alt: `Portrait of ${h.name}, ${h.office}`,
          licence: meta.licence, author: meta.author, sourceUrl: meta.sourceUrl,
        };
      } catch { skipped++; }
    } else if (file) skipped++;

    const first = h.name.split(' ')[0];
    const bio = [
      `${h.name} has served as ${h.office} since ${fmt(h.start)}.`,
      held.length > 1
        ? `${first} also holds ${joinList(held.slice(1).map((x) => x.office))}.`
        : `The office sits in the legislature of ${h.country} rather than its executive — a distinction that matters when reading what a parliament has "decided" as against what a government has done.`,
      `This record is published because the office statement carries a start date inside the last few years and no later holder is recorded — the two together are the evidence that it is current. Legislative office data is among the least reliably maintained parts of the source, so the office is re-checked every ${REVIEW_DAYS} days and the date above is what it was last confirmed against.`,
    ];
    const facts = [];
    if (h.dob) facts.push(named(h.birthPlace) ? `born on ${fmt(h.dob)} in ${h.birthPlace}` : `born on ${fmt(h.dob)}`);
    if (named(h.party)) facts.push(`a member of ${/^the /i.test(h.party) ? h.party : `the ${h.party}`}`);
    if (facts.length) bio.push(`${first} is ${joinList(facts)}.`);

    records.push({
      id: `person-${slug}`,
      name: h.name, fullName: h.name, slug, type: 'person',
      category: 'Parliament & Legislature',
      description: `${h.office} since ${new Date(h.start).getFullYear()}.`,
      tags: [h.iso.toLowerCase(), 'parliament', h.portfolio.toLowerCase().replace(/[^a-z]+/g, '-')],
      wikidataId: qid,
      ...(h.dob && (Date.now() - new Date(h.dob).getTime()) / (365.25 * 86400000) < 100 ? { birthDate: h.dob } : {}),
      ...(named(h.birthPlace) ? { birthPlace: h.birthPlace } : {}),
      ...(named(h.party) ? { party: h.party } : {}),
      ...(named(h.citizenship) ? { nationality: h.citizenship } : {}),
      ...(h.website ? { officialWebsite: h.website } : {}),
      country: h.country,
      ...(photo ? { photo } : {}),
      positions: held.map((x) => ({
        office: x.office,
        officeType: 'legislature',
        jurisdiction: x.country,
        iso2: x.iso,
        start: x.start,
      })),
      biography: bio,
      sources: [
        ...(h.website ? [{ tier: 1, label: `${h.name} — official page`, url: h.website, retrieved: TODAY }] : []),
        { tier: 3, label: `Wikidata ${qid} — office and start date`, url: `https://www.wikidata.org/wiki/${qid}`, retrieved: TODAY },
        ...(photo ? [{ tier: 3, label: 'Wikimedia Commons — portrait file and licence terms', url: photo.sourceUrl, retrieved: TODAY }] : []),
      ],
      lastVerified: TODAY,
      verifiedBy: 'Automated sync — Wikidata, recency-verified (unreviewed)',
      nextReview: NEXT_REVIEW,
      reviewIntervalDays: REVIEW_DAYS,
      created_at: NOW, updated_at: NOW,
    });
  }

  records.sort((a, b) => a.slug.localeCompare(b.slug));
  if (!DRY) fs.writeFileSync(OUT, JSON.stringify(records, null, 1));

  const countriesReached = new Set(records.flatMap((r) => r.positions.map((p) => p.iso2))).size;
  console.log('\nresult:');
  console.log(`  records written : ${records.length}${DRY ? ' (dry run)' : ''}`);
  console.log(`  countries       : ${countriesReached}`);
  console.log(`  with portrait   : ${records.filter((r) => r.photo).length} (downloaded ${downloaded}, excluded ${skipped})`);
  const byPortfolio = {};
  for (const r of records) for (const t of r.tags) if (!['government'].includes(t) && t.length > 3) byPortfolio[t] = (byPortfolio[t] ?? 0) + 1;
  console.log('  portfolios      :', Object.entries(byPortfolio).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(', '));
}

main().catch((e) => { console.error(e); process.exit(1); });
