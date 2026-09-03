/**
 * Presiding officers of national legislatures.
 *
 * Phase 4 held 97 profiles, drawn from offices that happened to be listed by
 * name. There are roughly 280 chambers across the 195 countries, so the gap was
 * never that the people do not exist. This works from each country's legislature
 * instead — P194, and the chambers it contains — and finds whoever presides.
 *
 * The guards are the ones the central bank and institution syncs needed, each
 * added after reading a wrong record:
 *   - the holder must be human and alive
 *   - the most recent term for the office decides, ended or not; where it has
 *     ended, nobody current is on file and the chamber is left alone
 *   - an undated term cannot be checked against any ceiling, so it is rejected
 *   - a deputy or acting speaker is not the speaker
 *   - a person with no birth date, birthplace or portrait is a stub, and a
 *     profile page built from one office line is not a profile
 *
 * Usage: node scripts/ingest-legislature-heads.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYNC_FILES } from './lib/sync-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PEOPLE_DIR = path.join(ROOT, 'src/data/people');
const OUT = path.join(PEOPLE_DIR, 'legislature-heads.json');
const PHOTO_DIR = path.join(ROOT, 'public/people');
const DRY = process.argv.includes('--dry-run');

const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const LICENCE_OK = /public domain|pdm|cc0|^cc by(?!-nc)|godl|^attribution$|no restrictions/i;

/** Speakers serve a parliamentary term; beyond this the statement was never closed. */
const MAX_TENURE_YEARS = 20;
const DEPUTY = /\b(deputy|vice[- ]|acting|interim|pro tempore|assistant)\b/i;

/**
 * P2388 does not always name the presiding office. For the Rajya Sabha it
 * returned Leader of the Opposition, which is a real office and the wrong one.
 */
const NOT_PRESIDING = /leader of the opposition|opposition leader|whip|secretary[- ]general|clerk|majority leader|minority leader/i;

/**
 * Legislative offices turn over faster than Wikidata records the successor, and
 * an open statement is no evidence the person still holds the seat. Reading the
 * full output, roughly a fifth of the statements that began before this date
 * named someone who had already left — Liberia's speaker, Nepal's, Kenya's —
 * while the recent ones were sound. Long-serving speakers who are genuinely
 * still in office are lost with them, Gérard Larcher and Valentina Matviyenko
 * among them, which is the cost of not publishing the others.
 */
const STATEMENT_SINCE = '2023-01-01';

/**
 * Chambers whose staleness nothing in the data can show. The Swiss National
 * Council elects its president for one year, but its office has fewer than two
 * closed terms on record, so the rotation check above has nothing to measure and
 * a two-year-old statement looks current. Excluded rather than published.
 */
const KNOWN_ROTATING = /Swiss National Council|Council of States/i;

async function sparql(query, attempts = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch('https://query.wikidata.org/sparql', {
        method: 'POST',
        headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
        body: new URLSearchParams({ query }),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`SPARQL ${res.status}`);
      return JSON.parse(text.replace(/[\u0000-\u001f]/g, ' ')).results.bindings;
    } catch (e) {
      if (i >= attempts) throw e;
      await new Promise((r) => setTimeout(r, 5000 * i));
    }
  }
}

const v = (row, k) => row[k]?.value;
const qidOf = (row, k) => v(row, k)?.split('/').pop();
const named = (s) => s && !/^Q\d+$/.test(s);
const dateOf = (s) => {
  const d = s?.slice(0, 10);
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slugify = (s) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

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
    } catch (e) {
      console.warn(`  licence batch failed: ${e.message}`);
    }
    await sleep(250);
  }
  return meta;
}

async function main() {
  const countries = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/countries/countries.json'), 'utf8'));
  const byIso = new Map(countries.map((c) => [c.iso2, c]));

  const published = [];
  for (const f of SYNC_FILES.filter((f) => f !== path.basename(OUT))) {
    const p = path.join(PEOPLE_DIR, f);
    if (fs.existsSync(p)) published.push(...JSON.parse(fs.readFileSync(p, 'utf8')));
  }
  const takenSlugs = new Set(published.map((p) => p.slug));
  const takenQids = new Set(published.map((p) => p.wikidataId).filter(Boolean));
  console.log(`${published.length} profiles already published`);

  const isoRows = await sparql(`
    SELECT ?country ?iso WHERE {
      ?country wdt:P297 ?iso .
      FILTER NOT EXISTS { ?country wdt:P576 ?dissolved }
    }`);
  const qidByIso = new Map();
  for (const r of isoRows) if (!qidByIso.has(v(r, 'iso'))) qidByIso.set(v(r, 'iso'), qidOf(r, 'country'));

  const wanted = countries.filter((c) => c.iso2 && qidByIso.has(c.iso2));
  console.log(`  ${wanted.length} countries`);

  // The legislature, and the chambers within it.
  const chambers = new Map(); // chamber QID -> { iso, label }
  const BATCH = 10;
  for (let i = 0; i < wanted.length; i += BATCH) {
    const slice = wanted.slice(i, i + BATCH);
    const values = slice.map((c) => `wd:${qidByIso.get(c.iso2)}`).join(' ');
    process.stdout.write(`\r  chambers ${Math.min(i + BATCH, wanted.length)}/${wanted.length} — ${chambers.size} found`);
    try {
      const rows = await sparql(`
        SELECT ?body ?bodyLabel ?country WHERE {
          VALUES ?country { ${values} }
          ?country wdt:P194 ?legislature .
          # A UNION branch does not see ?legislature bound outside it here, so
          # the chamber is taken optionally and the legislature stands in when
          # a country has only one.
          OPTIONAL { ?legislature wdt:P527 ?chamber }
          BIND(COALESCE(?chamber, ?legislature) AS ?body)
          FILTER NOT EXISTS { ?body wdt:P576 ?dissolved }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      const isoByQid = new Map(slice.map((c) => [qidByIso.get(c.iso2), c.iso2]));
      for (const r of rows) {
        const q = qidOf(r, 'body');
        if (!chambers.has(q)) chambers.set(q, { iso: isoByQid.get(qidOf(r, 'country')), label: v(r, 'bodyLabel') });
      }
    } catch (e) {
      console.log(`\n  chamber lookup failed for ${slice.map((c) => c.iso2).join(',')}: ${e.message}`);
    }
    await sleep(400);
  }
  process.stdout.write('\n');

  // P527 also returns a parliament's library, its chauffeur service and the
  // position "member of the Bundestag", so the candidates have to be checked
  // for actually being legislative bodies. Done as its own pass over the
  // collected ids rather than as a FILTER on the discovery query: against a
  // BIND-produced variable that filter silently matched nothing and every one
  // of the 195 countries came back empty.
  //
  // Neither type alone covers every chamber — the House of Commons is a
  // legislative chamber but not a legislature, and the US Congress is the
  // reverse — so either qualifies.
  {
    const all = [...chambers.keys()];
    const keep = new Set();
    for (let i = 0; i < all.length; i += 150) {
      const values = all.slice(i, i + 150).map((q) => `wd:${q}`).join(' ');
      try {
        const rows = await sparql(`
          SELECT ?body ?leg ?cham WHERE {
            VALUES ?body { ${values} }
            BIND(EXISTS { ?body wdt:P31/wdt:P279* wd:Q11204 } AS ?leg)
            BIND(EXISTS { ?body wdt:P31/wdt:P279* wd:Q10553309 } AS ?cham)
          }`);
        for (const r of rows) {
          if (v(r, 'leg') === 'true' || v(r, 'cham') === 'true') keep.add(qidOf(r, 'body'));
        }
      } catch (e) {
        console.log(`  chamber typing batch failed: ${e.message}`);
      }
      await sleep(300);
    }
    for (const q of [...chambers.keys()]) if (!keep.has(q)) chambers.delete(q);
    console.log(`  ${chambers.size} of ${all.length} candidates are legislative bodies`);
  }

  // The presiding office of each chamber, then everyone who has held it.
  const chamberQids = [...chambers.keys()];
  const officeOf = new Map();
  for (let i = 0; i < chamberQids.length; i += 60) {
    const values = chamberQids.slice(i, i + 60).map((q) => `wd:${q}`).join(' ');
    try {
      const rows = await sparql(`
        SELECT ?body ?office WHERE {
          VALUES ?body { ${values} }
          ?body wdt:P2388 ?office .
        }`);
      for (const r of rows) officeOf.set(qidOf(r, 'body'), qidOf(r, 'office'));
    } catch (e) {
      console.log(`  office lookup failed: ${e.message}`);
    }
    await sleep(300);
  }
  console.log(`  ${officeOf.size} of ${chamberQids.length} chambers name a presiding office`);

  const offices = [...new Set(officeOf.values())];
  const holders = new Map();
  for (let i = 0; i < offices.length; i += 40) {
    const values = offices.slice(i, i + 40).map((q) => `wd:${q}`).join(' ');
    process.stdout.write(`\r  holders ${Math.min(i + 40, offices.length)}/${offices.length}…`);
    try {
      const rows = await sparql(`
        SELECT ?pos ?posLabel ?person ?personLabel ?start ?ended ?dob ?birthPlaceLabel ?image ?partyLabel WHERE {
          VALUES ?pos { ${values} }
          ?person p:P39 ?st . ?st ps:P39 ?pos .
          ?person wdt:P31 wd:Q5 .
          FILTER NOT EXISTS { ?person wdt:P570 ?dod }
          OPTIONAL { ?st pq:P580 ?start }
          OPTIONAL { ?st pq:P582 ?ended }
          OPTIONAL { ?person wdt:P569 ?dob }
          OPTIONAL { ?person wdt:P19 ?birthPlace }
          OPTIONAL { ?person wdt:P18 ?image }
          OPTIONAL { ?person wdt:P102 ?party }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      for (const r of rows) {
        const pos = qidOf(r, 'pos');
        if (!holders.has(pos)) holders.set(pos, []);
        holders.get(pos).push({
          person: qidOf(r, 'person'),
          name: v(r, 'personLabel'),
          officeLabel: named(v(r, 'posLabel')) ? v(r, 'posLabel') : undefined,
          start: dateOf(v(r, 'start')),
          ended: dateOf(v(r, 'ended')),
          dob: dateOf(v(r, 'dob')),
          birthPlace: named(v(r, 'birthPlaceLabel')) ? v(r, 'birthPlaceLabel') : undefined,
          image: v(r, 'image'),
          party: named(v(r, 'partyLabel')) ? v(r, 'partyLabel') : undefined,
        });
      }
    } catch (e) {
      console.log(`\n  holder batch failed: ${e.message}`);
    }
    await sleep(350);
  }
  process.stdout.write('\n');

  const now = Date.now();
  const chosen = [];
  const gates = { noOffice: 0, noHolder: 0, latestEnded: 0, deputy: 0, undated: 0, tooLong: 0, taken: 0, stub: 0, stale: 0, overdue: 0, rotating: 0 };
  for (const [chamberQid, chamber] of chambers) {
    if (!chamber.iso || !byIso.has(chamber.iso)) continue;
    const office = officeOf.get(chamberQid);
    if (!office) { gates.noOffice++; continue; }
    const list = holders.get(office) ?? [];
    if (!list.length) { gates.noHolder++; continue; }
    const latest = list.reduce((a, b) => ((b.start ?? '') > (a.start ?? '') ? b : a));
    if (latest.ended) { gates.latestEnded++; continue; }
    if (!named(latest.name)) { gates.noHolder++; continue; }
    if (DEPUTY.test(latest.officeLabel ?? '') || NOT_PRESIDING.test(latest.officeLabel ?? '')) { gates.deputy++; continue; }
    if (KNOWN_ROTATING.test(latest.officeLabel ?? '')) { gates.rotating++; continue; }
    if (!latest.start) { gates.undated++; continue; }
    if (latest.start < STATEMENT_SINCE) { gates.stale++; continue; }
    // Some chambers rotate the chair annually — Switzerland's National Council
    // among them — so a two-year-old open statement there is a former holder,
    // while the same age means nothing for a five-year speakership. The office's
    // own closed terms say which kind it is.
    const spans = list
      .filter((h) => h.start && h.ended)
      .map((h) => new Date(h.ended).getTime() - new Date(h.start).getTime())
      .sort((a, b) => a - b);
    if (spans.length >= 2) {
      const typical = spans[Math.floor(spans.length / 2)];
      const held = now - new Date(latest.start).getTime();
      if (typical > 0 && held > typical * 2) { gates.overdue++; continue; }
    }
    if ((now - new Date(latest.start).getTime()) / 31557600000 > MAX_TENURE_YEARS) { gates.tooLong++; continue; }
    if (takenQids.has(latest.person)) { gates.taken++; continue; }
    if (!latest.dob && !latest.birthPlace && !latest.image) { gates.stub++; continue; }
    chosen.push({ ...latest, chamber });
  }
  console.log(`  gates → no presiding office ${gates.noOffice}, no holder ${gates.noHolder}, latest term ended ${gates.latestEnded}, deputy ${gates.deputy}, undated ${gates.undated}, began before ${STATEMENT_SINCE} ${gates.stale}, implausible term ${gates.tooLong}, past twice the office's usual term ${gates.overdue}, annually rotating ${gates.rotating}, stub ${gates.stub}, already published ${gates.taken}`);
  console.log(`  ${chosen.length} chambers resolved to a presiding officer`);

  const files = chosen.filter((c) => c.image).map((c) => decodeURIComponent(c.image.split('/').pop().replace(/_/g, ' ')));
  const licences = await fetchLicences(files);

  const records = [];
  let photosSaved = 0;
  for (const c of chosen) {
    const slug = slugify(c.name);
    if (!slug || takenSlugs.has(slug)) continue;
    takenSlugs.add(slug);
    const country = byIso.get(c.chamber.iso);
    const office = c.officeLabel ?? `Presiding officer of ${c.chamber.label}`;
    const since = c.start ? ` since ${c.start.slice(0, 4)}` : '';

    let photo;
    if (c.image) {
      const file = decodeURIComponent(c.image.split('/').pop().replace(/_/g, ' '));
      const meta = licences.get(file);
      if (meta?.thumbUrl && LICENCE_OK.test(meta.licence ?? '')) {
        try {
          const buf = Buffer.from(await (await fetch(meta.thumbUrl, { headers: UA })).arrayBuffer());
          if (buf.length > 1000) {
            if (!DRY) fs.writeFileSync(path.join(PHOTO_DIR, `${slug}.jpg`), buf);
            photo = {
              src: `/people/${slug}.jpg`,
              width: meta.width,
              height: meta.height,
              alt: `Portrait of ${c.name}, ${office}`,
              licence: meta.licence,
              author: meta.author,
              sourceUrl: meta.sourceUrl,
            };
            photosSaved++;
          }
        } catch { /* no photo rather than a broken one */ }
        await sleep(120);
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    records.push({
      id: `person-${slug}`,
      name: c.name,
      fullName: c.name,
      slug,
      type: 'person',
      category: 'Parliament & Legislature',
      description: `${office}${since}.`,
      tags: [c.chamber.iso.toLowerCase(), 'parliament'],
      wikidataId: c.person,
      ...(c.dob ? { birthDate: c.dob } : {}),
      ...(c.birthPlace ? { birthPlace: c.birthPlace } : {}),
      country: country.name,
      nationality: country.name,
      ...(c.party ? { party: c.party } : {}),
      ...(photo ? { photo } : {}),
      positions: [{
        office,
        officeType: 'legislature',
        jurisdiction: country.name,
        iso2: c.chamber.iso,
        ...(c.start ? { start: c.start } : {}),
        ...(c.party ? { party: c.party } : {}),
      }],
      biography: [
        `${c.name} is ${/^[aeiou]/i.test(office) ? 'an' : 'the'} ${office}${since}.`,
        `The office presides over ${c.chamber.label}, which places its holder in charge of what reaches a vote and when — procedural power that decides the fate of legislation as often as the arithmetic of the chamber does.`,
      ],
      sources: [{
        tier: 'B',
        label: 'Wikidata',
        url: `https://www.wikidata.org/wiki/${c.person}`,
        retrieved: today,
      }],
      lastVerified: today,
      verifiedBy: 'Automated sync — Wikidata legislative leadership, supersession-checked (unreviewed)',
      nextReview: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
      reviewIntervalDays: 90,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  records.sort((a, b) => a.name.localeCompare(b.name));
  if (!DRY) fs.writeFileSync(OUT, JSON.stringify(records, null, 1));

  const isos = new Set(records.map((r) => r.positions[0].iso2));
  console.log(`\nresult:${DRY ? ' (dry run — nothing written)' : ''}`);
  console.log(`  new presiding officers : ${records.length} across ${isos.size} countries`);
  console.log(`  with a photo           : ${photosSaved}`);
  for (const r of records.slice(0, 12)) {
    console.log(`     ${r.name.padEnd(28)} ${r.positions[0].office.slice(0, 44).padEnd(46)} ${r.country}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
