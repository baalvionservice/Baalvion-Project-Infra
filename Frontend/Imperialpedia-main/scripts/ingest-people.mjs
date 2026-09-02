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
       ?start ?countryLabel ?iso ?office ?officeLabel WHERE {
  ?country wdt:P31 wd:Q3624078 .
  FILTER NOT EXISTS { ?country wdt:P31 wd:Q3024240 }
  ?country wdt:P297 ?iso .
  ?country wdt:${prop} ?person .
  ?country p:${prop} ?st .
  ?st ps:${prop} ?person .
  ?person wdt:P31 wd:Q5 .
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

/**
 * Cabinet and parliamentary offices, Phase 3-4.
 *
 * The office entity's own P1308 "officeholder" statement is NOT sufficient on
 * its own: it is frequently never closed when a holder leaves, so the raw set
 * contained ministers who left office years ago and 136 people who have since
 * died. Requiring the person's own P39 statement to agree — the same
 * both-sides check used for heads of state — cuts 2,384 claimed officeholders
 * to 1,369 with corroboration on both records.
 */
const MINISTER_QUERY = `
SELECT ?person ?personLabel ?dob ?birthPlaceLabel ?partyLabel ?image ?website
       ?start ?countryLabel ?iso ?office ?officeLabel WHERE {
  ?office wdt:P1001 ?country .
  ?country wdt:P31 wd:Q3624078 .
  FILTER NOT EXISTS { ?country wdt:P31 wd:Q3024240 }
  ?country wdt:P297 ?iso .
  ?office p:P1308 ?ost .
  ?ost ps:P1308 ?person .
  FILTER NOT EXISTS { ?ost pq:P582 ?oend }
  ?person wdt:P31 wd:Q5 .
  FILTER NOT EXISTS { ?person wdt:P570 ?dod }
  # Corroboration: the person's own record must also show the office as current.
  ?person p:P39 ?pst .
  ?pst ps:P39 ?office .
  FILTER NOT EXISTS { ?pst pq:P582 ?pend }
  OPTIONAL { ?pst pq:P580 ?start }
  OPTIONAL { ?person wdt:P569 ?dob }
  OPTIONAL { ?person wdt:P19 ?birthPlace }
  OPTIONAL { ?person wdt:P102 ?party }
  OPTIONAL { ?person wdt:P18 ?image }
  OPTIONAL { ?person wdt:P856 ?website }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`;

/**
 * Offices worth a profile. An allowlist rather than a blocklist: the source
 * holds thousands of offices, most of which are not news-relevant, and
 * ambassadorial rows in particular joined to the wrong country in testing.
 */
const MINISTER_OFFICES = [
  [/\bforeign|external affairs/i, 'Government'],
  [/\bfinanc|treasur|budget|exchequer/i, 'Government'],
  [/\becono(my|mic)/i, 'Government'],
  [/defen[cs]e|armed forces/i, 'Government'],
  [/\binterior\b|home affairs/i, 'Government'],
  [/\bjustice\b|attorney general/i, 'Government'],
  [/\bhealth\b/i, 'Government'],
  [/\benergy\b|petroleum/i, 'Government'],
  [/\btrade\b|commerce/i, 'Government'],
  [/\beducation\b/i, 'Government'],
  [/agricultur/i, 'Government'],
  [/transport|infrastructure/i, 'Government'],
  [/environment|climate/i, 'Government'],
  [/technolog|digital/i, 'Government'],
  [/\bindustry\b/i, 'Government'],
  [/\bspeaker\b/i, 'Parliament & Legislature'],
  [/leader of the opposition|opposition leader/i, 'Parliament & Legislature'],
];

/**
 * Offices that read like ministries but are not: opposition shadow portfolios,
 * committee chairs, deputies and acting appointments. Listing a shadow
 * minister as the minister is a factual error, not a presentation one.
 */
const NOT_AN_OFFICE = /\bshadow\b|committee|deputy|vice[- ]minister|acting\b|state secretary|parliamentary secretary|spokesperson/i;

function ministerCategory(officeLabel) {
  if (NOT_AN_OFFICE.test(officeLabel)) return undefined;
  for (const [re, cat] of MINISTER_OFFICES) if (re.test(officeLabel)) return cat;
  return undefined;
}

const CENTRAL_BANK_QUERY = `
SELECT ?person ?personLabel ?dob ?birthPlaceLabel ?image ?website ?start
       ?countryLabel ?iso ?bankLabel ?office ?officeLabel WHERE {
  ?country wdt:P31 wd:Q3624078 .
  FILTER NOT EXISTS { ?country wdt:P31 wd:Q3024240 }
  ?country wdt:P297 ?iso .
  ?country wdt:P1304 ?bank .
  ?bank wdt:P488 ?person .
  ?bank p:P488 ?st .
  ?st ps:P488 ?person .
  ?person wdt:P31 wd:Q5 .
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
    } else if (kind === 'cb') {
      office = officeLabel && !/^Q\d+$/.test(officeLabel) ? officeLabel : `Head of ${bank ?? 'the central bank'}`;
      officeType = 'central-bank';
    } else {
      // Ministers keep the office label verbatim; an office we cannot name is
      // not worth a page.
      if (!officeLabel || /^Q\d+$/.test(officeLabel)) continue;
      if (!ministerCategory(officeLabel)) continue;
      office = officeLabel;
      officeType = /speaker|opposition/i.test(officeLabel) ? 'legislature' : 'cabinet-minister';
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
        ...(v(row, 'office') ? { officeQid: v(row, 'office').split('/').pop() } : {}),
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

/**
 * Second pass: everything Wikidata holds about these people beyond the single
 * office that put them in the set. This is what makes a profile substantial
 * without inventing anything — the full career, education, and the
 * predecessor/successor edges that turn isolated pages into a graph.
 */
async function enrich(qids) {
  const data = new Map(qids.map((q) => [q, { careers: [], education: [], occupations: [], citizenship: [], prev: [], next: [], birthName: undefined, social: undefined, languages: [], awards: [] }]));
  const BATCH = 60;

  for (let i = 0; i < qids.length; i += BATCH) {
    const values = qids.slice(i, i + BATCH).map((q) => `wd:${q}`).join(' ');
    process.stdout.write(`\r  enriching ${Math.min(i + BATCH, qids.length)}/${qids.length}…`);

    // Career history, with the office's own predecessor/successor edges.
    try {
      const rows = await sparql(`
        SELECT ?p ?posLabel ?start ?end ?ofLabel ?prev ?next WHERE {
          VALUES ?p { ${values} }
          ?p p:P39 ?st . ?st ps:P39 ?pos .
          OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
          OPTIONAL { ?st pq:P642 ?of }
          OPTIONAL { ?st pq:P1365 ?prev } OPTIONAL { ?st pq:P1366 ?next }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      for (const r of rows) {
        const q = v(r, 'p').split('/').pop();
        const label = v(r, 'posLabel');
        if (!label || /^Q\d+$/.test(label)) continue;
        // Transitional statuses are not offices, and a bare lowercase label
        // ("president") is an office whose jurisdiction qualifier is missing —
        // both read as errors on a profile.
        if (/-elect\b|-designate\b/i.test(label) || !/^[A-Z]/.test(label)) continue;
        const d = data.get(q);
        if (!d) continue;
        d.careers.push({
          office: v(r, 'ofLabel') && !/^Q\d+$/.test(v(r, 'ofLabel')) ? `${label} (${v(r, 'ofLabel')})` : label,
          start: dateOf(r, 'start'),
          end: dateOf(r, 'end'),
        });
        if (v(r, 'prev')) d.prev.push(v(r, 'prev').split('/').pop());
        if (v(r, 'next')) d.next.push(v(r, 'next').split('/').pop());
      }
    } catch (e) { console.warn(`\n  careers batch failed: ${e.message}`); }

    // Biographical attributes.
    try {
      const rows = await sparql(`
        SELECT ?p ?eduLabel ?occLabel ?citLabel ?birthName ?social ?langLabel ?awardLabel WHERE {
          VALUES ?p { ${values} }
          OPTIONAL { ?p wdt:P69 ?edu } OPTIONAL { ?p wdt:P106 ?occ }
          OPTIONAL { ?p wdt:P27 ?cit } OPTIONAL { ?p wdt:P1477 ?birthName }
          OPTIONAL { ?p wdt:P2002 ?social }
          OPTIONAL { ?p wdt:P1412 ?lang } OPTIONAL { ?p wdt:P166 ?award }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      for (const r of rows) {
        const q = v(r, 'p').split('/').pop();
        const d = data.get(q);
        if (!d) continue;
        const push = (arr, val) => { if (val && !/^Q\d+$/.test(val) && !arr.includes(val)) arr.push(val); };
        // Secondary schooling is recorded but reads oddly beside a university
        // list ("Harvard Law School and Shaker High School"), so keep tertiary.
        const edu = v(r, 'eduLabel');
        if (edu && !/\b(high school|secondary school|grammar school|primary school|gymnasium|lyc[ée]e|college preparatory)\b/i.test(edu)) {
          push(d.education, edu);
        }
        push(d.occupations, v(r, 'occLabel'));
        push(d.citizenship, v(r, 'citLabel'));
        push(d.languages, v(r, 'langLabel'));
        push(d.awards, v(r, 'awardLabel'));
        if (!d.birthName && v(r, 'birthName')) d.birthName = v(r, 'birthName');
        if (!d.social && v(r, 'social')) d.social = v(r, 'social');
      }
    } catch (e) { console.warn(`\n  attributes batch failed: ${e.message}`); }

    await new Promise((r) => setTimeout(r, 300));
  }
  process.stdout.write('\n');
  return data;
}

/**
 * Past holders of each office — the succession table that makes a profile a
 * reference page rather than a stub. Latest six ended terms per office.
 */
async function officeHistories(officeQids) {
  const out = new Map();
  const BATCH = 40;
  for (let i = 0; i < officeQids.length; i += BATCH) {
    const values = officeQids.slice(i, i + BATCH).map((q) => `wd:${q}`).join(' ');
    process.stdout.write(`\r  office histories ${Math.min(i + BATCH, officeQids.length)}/${officeQids.length}…`);
    try {
      const rows = await sparql(`
        SELECT ?office ?holder ?holderLabel ?start ?end WHERE {
          VALUES ?office { ${values} }
          ?holder p:P39 ?st . ?st ps:P39 ?office .
          ?holder wdt:P31 wd:Q5 .
          ?st pq:P582 ?end .
          OPTIONAL { ?st pq:P580 ?start }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      for (const r of rows) {
        const office = v(r, 'office').split('/').pop();
        const name = v(r, 'holderLabel');
        if (!name || /^Q\d+$/.test(name)) continue;
        if (!out.has(office)) out.set(office, []);
        out.get(office).push({
          qid: v(r, 'holder').split('/').pop(),
          name,
          start: dateOf(r, 'start'),
          end: dateOf(r, 'end'),
        });
      }
    } catch (e) { console.warn(`\n  office-history batch failed: ${e.message}`); }
    await new Promise((r) => setTimeout(r, 300));
  }
  process.stdout.write('\n');
  for (const [k, list] of out) {
    // Dedupe repeat terms of the same person, keep latest six distinct holders.
    list.sort((a, b) => (b.end ?? '').localeCompare(a.end ?? ''));
    const seen = new Set();
    out.set(k, list.filter((h) => !seen.has(h.qid) && seen.add(h.qid)).slice(0, 6));
  }
  return out;
}

/** ISO 3166-1 alpha-2 → world region routes that actually exist on the site. */
const EU_ISO = new Set('AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA'.split(' '));
const ASIA_ISO = new Set('AF AM AZ BH BD BT BN KH CY GE IN ID IR IQ IL JP JO KZ KW KG LA LB MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE'.split(' '));

function regionLinks(iso2) {
  const out = [];
  if (iso2 === 'US') out.push({ href: '/world/us', label: 'United States' });
  else if (iso2 === 'CN') out.push({ href: '/world/china', label: 'China' });
  else if (EU_ISO.has(iso2)) out.push({ href: '/world/europe', label: 'Europe' });
  else if (ASIA_ISO.has(iso2)) out.push({ href: '/world/asia', label: 'Asia' });
  return out;
}

function composeSummary(p, primary) {
  const year = primary.start ? new Date(primary.start).getFullYear() : undefined;
  const since = primary.start ? ` since ${year}` : '';
  return `${primary.office}${since}.`;
}

/** Party names take an article in running prose: "the Labour Party". */
function theParty(name) {
  if (!name) return '';
  return /^the /i.test(name) ? name : `the ${name}`;
}

/** List join that never produces "a, and b, and c". */
function joinList(items) {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function composeBiography(p, primary, extra) {
  const out = [];
  const fmt = (d) =>
    new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const monthYear = (d) =>
    new Date(d).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const first = p.name.split(' ')[0];
  // Deterministic per-person variety: the same page always reads the same,
  // but neighbouring pages open and flow differently.
  const seed = [...p.qid].reduce((a, c) => a + c.charCodeAt(0), 0);
  const pick = (n, arr) => arr[(seed + n) % arr.length];

  // Opening — office and tenure.
  if (primary.start) {
    out.push(
      pick(0, [
        `${p.name} has served as ${primary.office} since ${monthYear(primary.start)}.`,
        `${p.name} took office as ${primary.office} on ${fmt(primary.start)}.`,
        `Since ${monthYear(primary.start)}, ${p.name} has held the office of ${primary.office}.`,
        `${p.name} is the ${primary.office}, an office held since ${monthYear(primary.start)}.`,
      ]),
    );
  } else {
    out.push(`${p.name} currently holds the office of ${primary.office}.`);
  }

  // Concurrent offices.
  const concurrent = p.positions.filter((pos) => pos !== primary && !pos.end);
  if (concurrent.length) {
    out.push(
      pick(1, [
        `${first} also serves as ${concurrent.map((e) => e.office).join(' and as ')}.`,
        `Alongside that office, ${first} is ${concurrent.map((e) => e.office).join(' and ')}.`,
      ]),
    );
  }

  // Prior offices — the recorded career, most recent first.
  const prior = p.positions
    .filter((pos) => pos.end)
    .sort((a, b) => (b.end ?? '').localeCompare(a.end ?? ''))
    .slice(0, 4);
  if (prior.length === 1) {
    const c = prior[0];
    out.push(
      pick(2, [
        `${first} previously served as ${c.office}${c.end ? `, an office held until ${monthYear(c.end)}` : ''}.`,
        `Before this, ${first} was ${c.office}${c.start && c.end ? ` between ${c.start.slice(0, 4)} and ${c.end.slice(0, 4)}` : ''}.`,
      ]),
    );
  } else if (prior.length > 1) {
    const span = (c) => (c.start && c.end ? `${c.office} (${c.start.slice(0, 4)}–${c.end.slice(0, 4)})` : c.office);
    const list = prior.map(span);
    out.push(
      pick(2, [
        `Earlier offices include ${joinList(list)}.`,
        `The recorded career before this runs through ${joinList(list)}.`,
        `${first}'s previous public roles include ${joinList(list)}.`,
      ]),
    );
  }

  // Personal facts, only where recorded.
  if (p.dob) {
    const born = p.birthPlace ? `born on ${fmt(p.dob)} in ${p.birthPlace}` : `born on ${fmt(p.dob)}`;
    out.push(
      p.party
        ? pick(3, [
            `${first} was ${born}, and is a member of ${theParty(p.party)}.`,
            `A member of ${theParty(p.party)}, ${first} was ${born}.`,
          ])
        : `${first} was ${born}.`,
    );
  } else if (p.party) {
    out.push(`${first} is a member of ${theParty(p.party)}.`);
  }

  const edu = extra?.education ?? [];
  if (edu.length) {
    const three = edu.slice(0, 3);
    out.push(
      three.length === 1
        ? pick(4, [`${first} was educated at ${three[0]}.`, `${first} studied at ${three[0]}.`])
        : pick(4, [
            `${first} studied at ${joinList(three)}.`,
            `${first}'s education runs through ${joinList(three)}.`,
          ]),
    );
  }

  const occ = (extra?.occupations ?? []).filter((o) => !/politician/i.test(o)).slice(0, 3);
  if (occ.length) {
    out.push(
      pick(5, [
        `Before and alongside public office, ${first} has worked as ${joinList(occ)}.`,
        `${first}'s background outside politics is recorded as ${joinList(occ)}.`,
      ]),
    );
  }
  return out;
}

function primaryJurisdiction(p) {
  return p.positions[0].jurisdiction.split(', ').pop();
}

// Someone holding several offices leads with the most senior; an unranked
// office sorts last rather than accidentally outranking a head of state.
const PRIORITY = {
  'head-of-state': 0,
  'head-of-government': 1,
  'central-bank': 2,
  'cabinet-minister': 3,
  legislature: 4,
  other: 5,
};
const rankOf = (t) => PRIORITY[t] ?? 9;

async function main() {
  console.log('querying Wikidata…');
  const [hos, hog, cb, min] = [
    collect(await sparql(LEADER_QUERY('P35', 'P1906')), 'hos'),
    collect(await sparql(LEADER_QUERY('P6', 'P1313')), 'hog'),
    collect(await sparql(CENTRAL_BANK_QUERY), 'cb'),
    collect(await sparql(MINISTER_QUERY), 'min'),
  ];
  console.log(
    `  rows: heads of state ${hos.length}, heads of government ${hog.length}, ` +
      `central banks ${cb.length}, ministers/legislature ${min.length}`,
  );

  const merged = mergeByPerson([...hos, ...hog, ...cb, ...min]);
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

  console.log('enriching from Wikidata (careers, education, succession)…');
  const extras = await enrich(merged.filter((p) => !CURATED_SLUGS.has(p.slug)).map((p) => p.qid));
  const officeQids = [...new Set(merged.flatMap((p) => p.positions.map((x) => x.officeQid)).filter(Boolean))];
  console.log(`fetching office histories for ${officeQids.length} offices…`);
  const histories = await officeHistories(officeQids);
  const slugByQid = new Map(merged.map((p) => [p.qid, p.slug]));
  const nameByQid = new Map(merged.map((p) => [p.qid, p.name]));

  fs.mkdirSync(PHOTO_DIR, { recursive: true });
  let downloaded = 0, skippedLicence = 0, noPhoto = 0, failed = 0;
  const records = [];

  for (const p of merged) {
    if (CURATED_SLUGS.has(p.slug)) continue; // curated record wins entirely

    const extra = extras.get(p.qid);
    // Merge historical offices in as dated, ended positions.
    for (const c of extra?.careers ?? []) {
      if (!c.end) continue;
      const already = p.positions.some(
        (pos) => pos.office === c.office && (pos.end ?? null) === c.end,
      );
      if (already) continue;
      p.positions.push({
        office: c.office,
        officeType: 'other',
        jurisdiction: primaryJurisdiction(p),
        iso2: p.positions[0].iso2,
        ...(c.start ? { start: c.start } : {}),
        end: c.end,
      });
    }
    // Rows arrive for the same office from more than one query, and an office
    // left open on the institution's record can coexist with the same office
    // properly closed on the person's. Collapse all three cases so a profile
    // never shows one office twice, or shows a post the holder has left.
    const seenSpan = new Set();
    p.positions = p.positions.filter((pos) => {
      const key = `${pos.office}|${pos.start ?? ''}|${pos.end ?? ''}`;
      if (seenSpan.has(key)) return false;
      seenSpan.add(key);
      return true;
    });
    // An office that also appears with an end date only contradicts the current
    // claim if that term ended *after* the current one began. A term that closed
    // before it started is a genuine earlier stint — Putin and Trump both hold
    // their office now and held it before, and the naive version of this filter
    // deleted every such leader.
    p.positions = p.positions.filter((pos) => {
      if (pos.end) return true;
      const contradicting = p.positions.some(
        (other) =>
          other !== pos &&
          other.office === pos.office &&
          other.end &&
          (!pos.start || other.end > pos.start),
      );
      return !contradicting;
    });
    const seenCurrent = new Set();
    p.positions = p.positions.filter((pos) => {
      if (pos.end) return true;
      if (seenCurrent.has(pos.office)) return false;
      seenCurrent.add(pos.office);
      return true;
    });
    // A profile only entered this set because some source claimed the person
    // currently holds an office. If verification closed every one of them, the
    // claim was stale — publishing the record anyway would present a former
    // officeholder as serving. Drop it; a former-officeholder page is a
    // deliberate editorial decision, not a byproduct of a failed check.
    if (!p.positions.some((pos) => !pos.end)) continue;

    // Same-rank offices tie-break toward the person's own country: Macron is
    // genuinely a Co-Prince of Andorra, but his page should lead with the
    // French presidency.
    const home = extra?.citizenship?.[0];
    const away = (pos) => (home && pos.jurisdiction.split(', ').pop() !== home ? 1 : 0);
    p.positions.sort(
      (a, b) => rankOf(a.officeType) - rankOf(b.officeType) || away(a) - away(b),
    );
    const primary = p.positions[0];
    const category =
      primary.officeType === 'central-bank'
        ? 'Central Banks'
        : primary.officeType === 'cabinet-minister'
          ? 'Government'
          : primary.officeType === 'legislature'
            ? 'Parliament & Legislature'
            : 'World Leaders';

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
      tags: [primary.iso2?.toLowerCase(), category.toLowerCase().replace(/[^a-z]+/g, '-')].filter(Boolean),
      wikidataId: p.qid,
      // A serving officeholder implying an age over 100 is a wrong entity match
      // or a bad source date, not a remarkable fact — omit rather than publish.
      ...(p.dob && (Date.now() - new Date(p.dob).getTime()) / (365.25 * 86400000) < 100
        ? { birthDate: p.dob }
        : {}),
      ...(p.birthPlace && !/^Q\d+$/.test(p.birthPlace) ? { birthPlace: p.birthPlace } : {}),
      ...(p.party && !/^Q\d+$/.test(p.party) ? { party: p.party } : {}),
      ...(p.website ? { officialWebsite: p.website } : {}),
      country: primary.jurisdiction.split(', ').pop(),
      ...(extra?.citizenship?.length ? { nationality: extra.citizenship[0] } : {}),
      ...(extra?.education?.length ? { education: extra.education.slice(0, 4) } : {}),
      ...(extra?.occupations?.length ? { occupations: extra.occupations.slice(0, 4) } : {}),
      ...(extra?.languages?.length ? { languages: extra.languages.slice(0, 5) } : {}),
      ...(extra?.awards?.length ? { awards: extra.awards.slice(0, 5) } : {}),
      relatedRegions: regionLinks(primary.iso2),
      ...(primary.officeQid && histories.get(primary.officeQid)?.length
        ? {
            officeHistory: histories
              .get(primary.officeQid)
              .filter((h) => h.qid !== p.qid)
              .map((h) => ({
                name: h.name,
                ...(slugByQid.has(h.qid) ? { slug: slugByQid.get(h.qid) } : {}),
                ...(h.start ? { start: h.start } : {}),
                ...(h.end ? { end: h.end } : {}),
              })),
          }
        : {}),
      relatedPeople: [
        ...(extra?.prev ?? []).map((q) => ({ q, rel: 'Predecessor' })),
        ...(extra?.next ?? []).map((q) => ({ q, rel: 'Successor' })),
      ]
        .filter(({ q }) => slugByQid.has(q))
        .slice(0, 4)
        .map(({ q, rel }) => ({ href: `/people/${slugByQid.get(q)}`, label: `${rel}: ${nameByQid.get(q)}` })),
      ...(photo ? { photo } : {}),
      positions: p.positions,
      biography: composeBiography(p, primary, extra),
      sources,
      lastVerified: TODAY,
      verifiedBy: 'Automated sync — Wikidata (unreviewed)',
      nextReview: NEXT_REVIEW,
      reviewIntervalDays: 7,
      created_at: NOW,
      updated_at: NOW,
    });
  }

  // Succession links are built while merging, before verification drops any
  // record — so a predecessor who turns out to be a former holder leaves a link
  // to a page that will never exist. Resolve them against the final set.
  const published = new Set(records.map((r) => r.slug));
  let pruned = 0;
  for (const r of records) {
    if (!r.relatedPeople?.length) continue;
    const kept = r.relatedPeople.filter((l) => published.has(l.href.replace('/people/', '')));
    pruned += r.relatedPeople.length - kept.length;
    if (kept.length) r.relatedPeople = kept;
    else delete r.relatedPeople;
  }
  if (pruned) console.log(`  pruned ${pruned} succession links to unpublished profiles`);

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
