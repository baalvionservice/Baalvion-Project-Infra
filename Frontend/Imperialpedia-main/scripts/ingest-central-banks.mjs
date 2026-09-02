/**
 * Central bank governors for the countries the national-leader sync misses.
 *
 * That sync finds a governor only where the country carries P1304 (central
 * bank) *and* the bank carries P488 (chairperson). Both hold for 63 countries
 * and the conjunction fails for the rest — usually because the bank is linked
 * from its own side (P17) rather than the country's, or because its head is
 * recorded as officeholder (P1308) rather than chairperson.
 *
 * This widens both halves and writes a separate file, so the richer records the
 * existing sync already produced are left exactly as they are; the dedupe pass
 * drops anything published twice.
 *
 * Guards carried over from the other syncs, each of which caught real errors:
 * the person must be human, alive, and their term must not exceed a plausible
 * ceiling — an unclosed P1308 statement is the usual way a predecessor gets
 * published as the incumbent.
 *
 * Usage: node scripts/ingest-central-banks.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PEOPLE_DIR = path.join(ROOT, 'src/data/people');
const OUT = path.join(PEOPLE_DIR, 'central-banks.json');
const PHOTO_DIR = path.join(ROOT, 'public/people');
const DRY = process.argv.includes('--dry-run');

const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const LICENCE_OK = /public domain|pdm|cc0|^cc by(?!-nc)|godl|^attribution$|no restrictions/i;

/**
 * No central banker has served 45 years. A term longer than this means the
 * statement was never closed when the holder left.
 */
const MAX_TENURE_YEARS = 45;

/** A deputy or acting head is not the governor, and must not be published as one. */
const DEPUTY = /\b(deputy|vice[- ]|acting|interim|first deputy)\b/i;

/**
 * Countries where the source is stale in a way none of the checks can see: the
 * bank's statement is open, the person's statement is open, and no successor is
 * recorded anywhere, so nothing in the data contradicts a name that is years out
 * of date. Excluded rather than published, because a wrong incumbent is worse
 * than a missing one. Remove an entry once Wikidata records the succession.
 */
const KNOWN_STALE = new Map([
  ['ES', 'Bank of Spain: the open statement is the 2024 acting governor, not the governor'],
  ['PK', 'State Bank of Pakistan: the open statement is a governor who left in 2022'],
]);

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
      // eslint-disable-next-line no-control-regex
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

  // Who is already published, so this only fills gaps.
  const existingFiles = ['generated.json', 'institutions.json', 'business.json', 'ministers.json', 'parliament.json', 'factbook.json'];
  const published = [];
  for (const f of existingFiles) {
    const p = path.join(PEOPLE_DIR, f);
    if (fs.existsSync(p)) published.push(...JSON.parse(fs.readFileSync(p, 'utf8')));
  }
  const takenSlugs = new Set(published.map((p) => p.slug));
  const takenQids = new Set(published.map((p) => p.wikidataId).filter(Boolean));
  const coveredIsos = new Set(
    published
      .filter((p) => (p.positions ?? []).some((x) => x.officeType === 'central-bank' && !x.end))
      .map((p) => p.positions.find((x) => x.officeType === 'central-bank')?.iso2)
      .filter(Boolean),
  );
  console.log(`${coveredIsos.size} countries already have a central banker; ${published.length} profiles published`);

  // ISO to Wikidata, resolved once.
  const isoRows = await sparql(`
    SELECT ?country ?iso WHERE {
      ?country wdt:P297 ?iso .
      FILTER NOT EXISTS { ?country wdt:P576 ?dissolved }
    }`);
  const qidByIso = new Map();
  for (const r of isoRows) if (!qidByIso.has(v(r, 'iso'))) qidByIso.set(v(r, 'iso'), qidOf(r, 'country'));

  const wanted = countries.filter((c) => c.iso2 && !coveredIsos.has(c.iso2) && qidByIso.has(c.iso2));
  console.log(`  ${wanted.length} countries to look for`);

  // The bank, from either direction: the country's P1304, or anything typed a
  // central bank that names this country as its own.
  const banks = new Map(); // bankQid -> { iso, label }
  const BATCH = 8;
  for (let i = 0; i < wanted.length; i += BATCH) {
    const slice = wanted.slice(i, i + BATCH);
    const values = slice.map((c) => `wd:${qidByIso.get(c.iso2)}`).join(' ');
    process.stdout.write(`\r  banks ${Math.min(i + BATCH, wanted.length)}/${wanted.length} — ${banks.size} found`);
    try {
      const rows = await sparql(`
        SELECT ?bank ?bankLabel ?country WHERE {
          VALUES ?country { ${values} }
          { ?country wdt:P1304 ?bank }
          UNION
          { ?bank wdt:P31/wdt:P279* wd:Q66344 ; wdt:P17 ?country }
          FILTER NOT EXISTS { ?bank wdt:P576 ?dissolved }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      const isoByQid = new Map(slice.map((c) => [qidByIso.get(c.iso2), c.iso2]));
      for (const r of rows) {
        const q = qidOf(r, 'bank');
        if (!banks.has(q)) banks.set(q, { iso: isoByQid.get(qidOf(r, 'country')), label: v(r, 'bankLabel') });
      }
    } catch (e) {
      console.log(`\n  bank lookup failed for ${slice.map((c) => c.iso2).join(',')}: ${e.message}`);
    }
    await sleep(400);
  }
  process.stdout.write('\n');

  // The head, from either P488 (chairperson) or P1308 (officeholder).
  const bankQids = [...banks.keys()];
  const holders = []; // { bank, person, start, officeLabel }
  for (let i = 0; i < bankQids.length; i += 60) {
    const values = bankQids.slice(i, i + 60).map((q) => `wd:${q}`).join(' ');
    process.stdout.write(`\r  heads ${Math.min(i + 60, bankQids.length)}/${bankQids.length}…`);
    try {
      const rows = await sparql(`
        SELECT ?bank ?person ?personLabel ?start ?dob ?birthPlaceLabel ?image ?website ?posLabel WHERE {
          VALUES ?bank { ${values} }
          { ?bank p:P488 ?st . ?st ps:P488 ?person }
          UNION
          { ?bank p:P1308 ?st . ?st ps:P1308 ?person }
          FILTER NOT EXISTS { ?st pq:P582 ?ended }
          ?person wdt:P31 wd:Q5 .
          FILTER NOT EXISTS { ?person wdt:P570 ?dod }
          OPTIONAL { ?st pq:P580 ?start }
          OPTIONAL { ?person wdt:P569 ?dob }
          OPTIONAL { ?person wdt:P19 ?birthPlace }
          OPTIONAL { ?person wdt:P18 ?image }
          OPTIONAL { ?person wdt:P856 ?website }
          OPTIONAL { ?bank wdt:P2388 ?pos }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      for (const r of rows) {
        holders.push({
          bank: qidOf(r, 'bank'),
          person: qidOf(r, 'person'),
          name: v(r, 'personLabel'),
          start: dateOf(v(r, 'start')),
          dob: dateOf(v(r, 'dob')),
          birthPlace: named(v(r, 'birthPlaceLabel')) ? v(r, 'birthPlaceLabel') : undefined,
          image: v(r, 'image'),
          website: v(r, 'website'),
          officeLabel: named(v(r, 'posLabel')) ? v(r, 'posLabel') : undefined,
        });
      }
    } catch (e) {
      console.log(`\n  head lookup batch failed: ${e.message}`);
    }
    await sleep(400);
  }
  process.stdout.write('\n');
  console.log(`  ${holders.length} open head-of-bank statements`);

  // One per country: the most recently started claim wins, which is also the
  // supersession check — an older unclosed statement loses to a newer one.
  const now = Date.now();
  const best = new Map(); // iso -> holder
  const gates = { noBank: 0, noName: 0, tooLong: 0, alreadyPublished: 0 };
  for (const h of holders) {
    const bank = banks.get(h.bank);
    if (!bank?.iso) { gates.noBank++; continue; }
    if (!named(h.name)) { gates.noName++; continue; }
    if (h.start && (now - new Date(h.start).getTime()) / 31557600000 > MAX_TENURE_YEARS) { gates.tooLong++; continue; }
    if (takenQids.has(h.person)) { gates.alreadyPublished++; continue; }
    const prev = best.get(bank.iso);
    if (!prev || (h.start ?? '') > (prev.start ?? '')) best.set(bank.iso, { ...h, bankLabel: bank.label, iso: bank.iso });
  }
  console.log(`  gates → no bank ${gates.noBank}, unnamed ${gates.noName}, implausible term ${gates.tooLong}, already published ${gates.alreadyPublished}`);
  console.log(`  ${best.size} countries resolved to a governor`);

  // Supersession, from the person side. The bank's statement being open only
  // means nobody closed it; if someone else holds the same office with a later
  // start, they are the incumbent. Wikidata still shows Juan José Echavarría
  // running Colombia's Banco de la República, which he left in 2021, because
  // his successor was recorded on the office rather than on the bank.
  const officeOf = new Map(); // bankQid -> office QID
  try {
    const rows = await sparql(`
      SELECT ?bank ?pos WHERE {
        VALUES ?bank { ${[...best.values()].map((h) => `wd:${h.bank}`).join(' ')} }
        ?bank wdt:P2388 ?pos .
      }`);
    for (const r of rows) officeOf.set(qidOf(r, 'bank'), qidOf(r, 'pos'));
  } catch (e) {
    console.log(`  office lookup failed: ${e.message}`);
  }

  const officeQids = [...new Set(officeOf.values())];
  const latestByOffice = new Map(); // office QID -> { person, name, start }
  if (officeQids.length) {
    try {
      const rows = await sparql(`
        SELECT ?pos ?person ?personLabel ?start WHERE {
          VALUES ?pos { ${officeQids.map((q) => `wd:${q}`).join(' ')} }
          ?person p:P39 ?st . ?st ps:P39 ?pos .
          ?person wdt:P31 wd:Q5 .
          FILTER NOT EXISTS { ?person wdt:P570 ?dod }
          OPTIONAL { ?st pq:P580 ?start }
          OPTIONAL { ?st pq:P582 ?ended }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      // Closed statements count as evidence too: the most recent term for an
      // office is the truth about who last held it, whether or not anyone
      // remembered to close the one before. Where the latest term is itself
      // closed, nobody current is on record and the country is left alone —
      // Wikidata still shows Reza Baqir running Pakistan's central bank, an
      // office he left in 2022, with no successor recorded.
      for (const r of rows) {
        const pos = qidOf(r, 'pos');
        const start = dateOf(v(r, 'start'));
        const prev = latestByOffice.get(pos);
        if (!prev || (start ?? '') > (prev.start ?? '')) {
          latestByOffice.set(pos, {
            person: qidOf(r, 'person'),
            name: v(r, 'personLabel'),
            start,
            ended: dateOf(v(r, 'ended')),
          });
        }
      }
    } catch (e) {
      console.log(`  supersession query failed: ${e.message}`);
    }
  }

  for (const [iso, h] of [...best]) {
    const pos = officeOf.get(h.bank);
    if (DEPUTY.test(h.officeLabel ?? '')) {
      console.log(`  dropped ${h.name} (${iso}): a deputy is not the office`);
      best.delete(iso);
      continue;
    }
    const latest = pos ? latestByOffice.get(pos) : undefined;
    if (latest && latest.ended && latest.person === h.person) {
      console.log(`  dropped ${h.name} (${iso}): the office's latest term is closed`);
      best.delete(iso);
      continue;
    }
    if (latest && latest.person !== h.person && (latest.start ?? '') > (h.start ?? '')) {
      console.log(`  superseded ${h.name} (${iso}) by ${latest.name}${latest.start ? ` from ${latest.start.slice(0, 4)}` : ''}${latest.ended ? ' (also ended — dropping)' : ''}`);
      if (takenQids.has(latest.person) || !named(latest.name) || latest.ended) {
        best.delete(iso);
      } else {
        best.set(iso, { ...h, person: latest.person, name: latest.name, start: latest.start, dob: undefined, birthPlace: undefined, image: undefined, website: undefined });
      }
    }
  }

  // Both-sides corroboration, the check that keeps a predecessor off the page.
  // The bank's own statement is frequently never closed: Wikidata still lists
  // Indrajit Coomaraswamy as head of the Central Bank of Sri Lanka, an office
  // he left in 2019, while his own record shows the position ended. Where the
  // person's P39 contradicts the bank, the person is believed.
  const candidateQids = [...best.values()].map((h) => h.person);
  const contradicted = new Set();
  if (candidateQids.length) {
    try {
      const rows = await sparql(`
        SELECT ?p ?posLabel ?end WHERE {
          VALUES ?p { ${candidateQids.map((q) => `wd:${q}`).join(' ')} }
          ?p p:P39 ?st . ?st ps:P39 ?pos .
          OPTIONAL { ?st pq:P582 ?end }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      const open = new Map();
      const closed = new Map();
      const BANKISH = /governor|central bank|monetary authority|reserve bank|national bank|bank of/i;
      for (const r of rows) {
        const q = qidOf(r, 'p');
        const label = v(r, 'posLabel');
        if (!named(label) || !BANKISH.test(label)) continue;
        (v(r, 'end') ? closed : open).set(q, true);
      }
      for (const q of candidateQids) {
        if (closed.has(q) && !open.has(q)) contradicted.add(q);
      }
    } catch (e) {
      console.log(`  corroboration query failed: ${e.message} — publishing nothing unverified`);
      for (const q of candidateQids) contradicted.add(q);
    }
  }
  for (const [iso, h] of [...best]) {
    if (contradicted.has(h.person)) {
      console.log(`  dropped ${h.name} (${iso}): own record shows the office ended`);
      best.delete(iso);
    }
  }
  console.log(`  ${best.size} survive corroboration`);

  // Anyone swapped in by the supersession pass arrived as a name and a QID.
  // Fetch the same details the bank-side query returned, so a corrected record
  // is not thinner than the wrong one it replaced.
  const needDetail = [...best.values()].filter((h) => !h.dob && !h.image);
  if (needDetail.length) {
    try {
      const rows = await sparql(`
        SELECT ?p ?dob ?birthPlaceLabel ?image ?website WHERE {
          VALUES ?p { ${needDetail.map((h) => `wd:${h.person}`).join(' ')} }
          OPTIONAL { ?p wdt:P569 ?dob }
          OPTIONAL { ?p wdt:P19 ?birthPlace }
          OPTIONAL { ?p wdt:P18 ?image }
          OPTIONAL { ?p wdt:P856 ?website }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
        }`);
      const detail = new Map();
      for (const r of rows) detail.set(qidOf(r, 'p'), r);
      for (const [iso, h] of best) {
        const r = detail.get(h.person);
        if (!r) continue;
        best.set(iso, {
          ...h,
          dob: h.dob ?? dateOf(v(r, 'dob')),
          birthPlace: h.birthPlace ?? (named(v(r, 'birthPlaceLabel')) ? v(r, 'birthPlaceLabel') : undefined),
          image: h.image ?? v(r, 'image'),
          website: h.website ?? v(r, 'website'),
        });
      }
      console.log(`  details filled for ${needDetail.length} superseded holders`);
    } catch (e) {
      console.log(`  detail lookup failed: ${e.message}`);
    }
  }

  // Photos, licence-checked and self-hosted like every other sync.
  const withImages = [...best.values()].filter((h) => h.image);
  const files = withImages.map((h) => decodeURIComponent(h.image.split('/').pop().replace(/_/g, ' ')));
  const licences = await fetchLicences(files);
  console.log(`  ${licences.size} image licences resolved for ${files.length} candidates`);

  const records = [];
  let photosSaved = 0;
  for (const h of best.values()) {
    const country = byIso.get(h.iso);
    if (!country) continue;
    if (KNOWN_STALE.has(h.iso)) {
      console.log(`  excluded ${h.name} (${h.iso}): ${KNOWN_STALE.get(h.iso)}`);
      continue;
    }
    const slugBase = slugify(h.name);
    if (!slugBase || takenSlugs.has(slugBase)) continue;
    takenSlugs.add(slugBase);

    const office = h.officeLabel ?? `Head of ${h.bankLabel ?? 'the central bank'}`;
    const since = h.start ? ` since ${h.start.slice(0, 4)}` : '';

    let photo;
    if (h.image) {
      const file = decodeURIComponent(h.image.split('/').pop().replace(/_/g, ' '));
      const meta = licences.get(file);
      if (meta?.thumbUrl && LICENCE_OK.test(meta.licence ?? '')) {
        try {
          const buf = Buffer.from(await (await fetch(meta.thumbUrl, { headers: UA })).arrayBuffer());
          if (buf.length > 1000) {
            if (!DRY) fs.writeFileSync(path.join(PHOTO_DIR, `${slugBase}.jpg`), buf);
            photo = {
              src: `/people/${slugBase}.jpg`,
              width: meta.width,
              height: meta.height,
              alt: `Portrait of ${h.name}, ${office}`,
              licence: meta.licence,
              author: meta.author,
              sourceUrl: meta.sourceUrl,
            };
            photosSaved++;
          }
        } catch { /* an unreachable image simply leaves the profile without one */ }
        await sleep(120);
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const nextReview = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
    records.push({
      id: `person-${slugBase}`,
      name: h.name,
      fullName: h.name,
      slug: slugBase,
      type: 'person',
      category: 'Central Banks',
      description: `${office}${since}.`,
      tags: [h.iso.toLowerCase(), 'central-banks'],
      wikidataId: h.person,
      ...(h.dob ? { birthDate: h.dob } : {}),
      ...(h.birthPlace ? { birthPlace: h.birthPlace } : {}),
      country: country.name,
      nationality: country.name,
      ...(h.website ? { officialWebsite: h.website } : {}),
      ...(photo ? { photo } : {}),
      positions: [{
        office,
        officeType: 'central-bank',
        jurisdiction: h.bankLabel ? `${h.bankLabel}, ${country.name}` : country.name,
        iso2: h.iso,
        ...(h.start ? { start: h.start } : {}),
      }],
      biography: [
        `${h.name} is ${/^[aeiou]/i.test(office) ? 'an' : 'the'} ${office}${since}.`,
        `${h.bankLabel ?? 'The central bank'} sets monetary policy for ${country.name}, which makes its head one of the few officials whose decisions reach every borrower and saver in the country without passing through a legislature.`,
      ],
      sources: [{
        tier: 'B',
        label: 'Wikidata',
        url: `https://www.wikidata.org/wiki/${h.person}`,
        retrieved: today,
      }],
      lastVerified: today,
      verifiedBy: 'Automated sync — Wikidata central bank leadership, supersession-checked (unreviewed)',
      nextReview,
      reviewIntervalDays: 90,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  records.sort((a, b) => a.name.localeCompare(b.name));
  if (!DRY) fs.writeFileSync(OUT, JSON.stringify(records, null, 1));

  console.log(`\nresult:${DRY ? ' (dry run — nothing written)' : ''}`);
  console.log(`  new central bankers : ${records.length}`);
  console.log(`  with a photo        : ${photosSaved}`);
  console.log(`  countries now covered: ${coveredIsos.size + records.length}/195`);
  for (const r of records.slice(0, 8)) {
    console.log(`     ${r.name.padEnd(28)} ${r.positions[0].office.slice(0, 46)}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
