/**
 * Phase 5 — international institution leadership.
 *
 * Unlike heads of state, these offices cannot be discovered by walking a
 * property from the country: the link between an organisation and its top
 * office is modelled inconsistently in Wikidata (P361, P1001 and P2389 are all
 * used, and the org→position edge is often simply absent). A generic crawl
 * returned 14 people and missed the UN Secretary-General, the IMF and the World
 * Bank, so the offices are named explicitly instead — a curated list of the
 * institutions the plan actually calls for.
 *
 * Holders are read from BOTH directions (the office's P1308 and the person's
 * P39) because either side alone is incomplete: 9 of 19 offices carried P1308,
 * the rest record the holder only on the person. Where both exist and disagree,
 * the person's record wins — it is the side that gets closed when someone
 * leaves.
 *
 * Writes src/data/people/institutions.json in the same PersonEntity shape.
 * Usage: node scripts/ingest-institutions.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/people/institutions.json');
const PHOTO_DIR = path.join(ROOT, 'public/people');
const DRY = process.argv.includes('--dry-run');

const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const TODAY = new Date().toISOString().slice(0, 10);
const NOW = new Date().toISOString();
const NEXT_REVIEW = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
const LICENCE_OK = /public domain|pdm|cc0|^cc by(?!-nc)|godl|^attribution$|no restrictions/i;

/**
 * Maximum plausible tenure per office, in years — the statutory term multiplied
 * by the renewals the office actually allows, plus a margin.
 *
 * Both-sides corroboration is not enough on its own here: when an institution
 * and a former holder are both simply un-updated, the two agree with each other
 * and the record looks verified. Three of nineteen were stale that way — an
 * OPEC secretary general who served in 2004 with no start date at all, an
 * African Union chair whose two four-year terms expired, and a UN General
 * Assembly president whose session runs for exactly one year. A term ceiling
 * catches precisely that class without needing to know who replaced them.
 */
const MAX_TENURE_YEARS = {
  Q1161813: 1.6, // UNGA President — one annual session
  Q2571270: 8.5, // African Union Commission Chair — 4 years, two terms
  Q81066: 10.5, // UN Secretary-General — 5 years, two terms
  Q62070236: 10.5, // WHO Director-General — 5 years, two terms
  Q20054152: 10.5, // IMF Managing Director — 5 years, renewable
  Q4166474: 10.5, // World Bank President — 5 years, renewable
  Q5280514: 8.5, // WTO Director-General — 4 years, renewable
  Q605440: 8.5, // ECB President — single 8-year term
  Q8882: 10.5, // European Commission President — 5 years, renewable
  Q735587: 5.5, // European Council President — 2.5 years, renewable once
  Q634291: 5.5, // EU High Representative — 5 years
  Q740126: 5.5, // European Parliament President — 2.5 years, renewable once
  Q167662: 8.5, // NATO Secretary General — 4 years, extendable
  Q27929540: 10.5, // OECD Secretary-General — 5 years, renewable
  Q6596647: 6.5, // OPEC Secretary General — 3 years, renewable
  Q1328043: 5.5, // ASEAN Secretary-General — 5 years, non-renewable
  Q65782205: 8.5, // IAEA Director General — 4 years, renewable
  Q111363853: 10.5, // ILO Director-General — 5 years, renewable
  Q28784183: 8.5, // UNESCO Director-General — 4 years, renewable
  Q66566041: 8.5, // FAO Director-General — 4 years, renewable
  Q27832358: 10.5, // UN High Commissioner for Refugees — 5 years, renewable
};

/**
 * Deputy and second-tier offices. The plan asks for roughly 60-80 officials
 * across these bodies, not one per institution: deputy secretaries-general,
 * deputy managing directors and chief economists are quoted in market coverage
 * as often as the principals, and an institution page with a single name on it
 * understates how these bodies actually work.
 */
const DEPUTY_OFFICES = {
  Q3099742: ['United Nations', 'UN'],
  Q65648482: ['NATO', 'NATO'],
  Q651703: ['European Commission', 'EU'],
  Q2628663: ['World Bank Group', 'World Bank'],
  Q6573783: ['International Monetary Fund', 'IMF'],
  Q20007743: ['Eurogroup', 'Eurogroup'],
};

/**
 * Several of these offices are held by more than one person at once — the
 * European Commission genuinely has multiple vice-presidents — so a single
 * latest-holder rule would be wrong. But the source also carries whole expired
 * cohorts alongside current ones: the 2019 Commission's vice-presidents sit
 * beside the 2024 intake, the Eurogroup lists a 2013 president next to a 2025
 * one, and the World Bank shows six simultaneous chief economists, none dated.
 *
 * The rule that fits both facts: within an office, drop undated holders when
 * any dated one exists, then keep only the cohort that began within eighteen
 * months of the most recent start.
 */
const COHORT_WINDOW_MS = 18 * 30 * 86400000;

/** office QID → the institution it leads, and that institution's short name. */
const OFFICES = {
  Q81066: ['United Nations', 'UN'],
  Q1161813: ['United Nations General Assembly', 'UN'],
  Q27832358: ['UNHCR', 'UNHCR'],
  Q28784183: ['UNESCO', 'UNESCO'],
  Q66566041: ['Food and Agriculture Organization', 'FAO'],
  Q111363853: ['International Labour Organization', 'ILO'],
  Q62070236: ['World Health Organization', 'WHO'],
  Q65782205: ['International Atomic Energy Agency', 'IAEA'],
  Q20054152: ['International Monetary Fund', 'IMF'],
  Q4166474: ['World Bank Group', 'World Bank'],
  Q5280514: ['World Trade Organization', 'WTO'],
  Q27929540: ['OECD', 'OECD'],
  Q6596647: ['OPEC', 'OPEC'],
  Q167662: ['NATO', 'NATO'],
  Q8882: ['European Commission', 'EU'],
  Q735587: ['European Council', 'EU'],
  Q740126: ['European Parliament', 'EU'],
  Q605440: ['European Central Bank', 'ECB'],
  Q634291: ['European Union', 'EU'],
  Q2571270: ['African Union Commission', 'African Union'],
  Q1328043: ['ASEAN', 'ASEAN'],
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
      // A raw control character in a label breaks JSON.parse; strip the C0 range.
      // The control characters in this class are the point of it, not a mistake.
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
  const raw = v(row, k);
  const d = raw?.slice(0, 10);
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined;
};
const slugify = (n) =>
  n.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’.]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
const joinList = (a) => (a.length <= 1 ? a[0] ?? '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

// Deputies join the same pipeline. They declare no term ceiling: several are
// held by more than one person at once, so the cohort rule below governs them
// instead.
for (const [qid, meta] of Object.entries(DEPUTY_OFFICES)) if (!OFFICES[qid]) OFFICES[qid] = meta;

const VALUES = Object.keys(OFFICES).map((q) => `wd:${q}`).join(' ');

/** Person side: the holder's own record says the office is current. */
const PERSON_SIDE = `
SELECT ?pos ?person ?personLabel ?dob ?birthPlaceLabel ?image ?website ?start ?citLabel WHERE {
  VALUES ?pos { ${VALUES} }
  ?person p:P39 ?st . ?st ps:P39 ?pos .
  FILTER NOT EXISTS { ?st pq:P582 ?end }
  ?person wdt:P31 wd:Q5 .
  FILTER NOT EXISTS { ?person wdt:P570 ?dod }
  OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?person wdt:P569 ?dob }
  OPTIONAL { ?person wdt:P19 ?birthPlace }
  OPTIONAL { ?person wdt:P18 ?image }
  OPTIONAL { ?person wdt:P856 ?website }
  OPTIONAL { ?person wdt:P27 ?cit }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`;

/** Office side: used only where the person side records nothing. */
const OFFICE_SIDE = `
SELECT ?pos ?posLabel ?person ?personLabel ?dob ?birthPlaceLabel ?image ?website ?start ?citLabel WHERE {
  VALUES ?pos { ${VALUES} }
  ?pos p:P1308 ?st . ?st ps:P1308 ?person .
  FILTER NOT EXISTS { ?st pq:P582 ?end }
  ?person wdt:P31 wd:Q5 .
  FILTER NOT EXISTS { ?person wdt:P570 ?dod }
  # If the person's own record closes this office, the org's claim is stale.
  FILTER NOT EXISTS { ?person p:P39 ?pst . ?pst ps:P39 ?pos . ?pst pq:P582 ?pe }
  OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?person wdt:P569 ?dob }
  OPTIONAL { ?person wdt:P19 ?birthPlace }
  OPTIONAL { ?person wdt:P18 ?image }
  OPTIONAL { ?person wdt:P856 ?website }
  OPTIONAL { ?person wdt:P27 ?cit }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`;

const OFFICE_LABELS = `
SELECT ?pos ?posLabel WHERE {
  VALUES ?pos { ${VALUES} }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
}`;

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
    await new Promise((r) => setTimeout(r, 250));
  }
  return meta;
}

/**
 * Same enrichment the national-leader sync runs: full career, education,
 * occupations, languages and honours. Without it an institution profile is a
 * single office and a birth date, and reads far thinner than a head of state's.
 */
async function enrich(qids) {
  const out = new Map(qids.map((q) => [q, { careers: [], education: [], occupations: [], languages: [], awards: [] }]));
  const values = qids.map((q) => `wd:${q}`).join(' ');
  try {
    const rows = await sparql(`
      SELECT ?p ?posLabel ?start ?end WHERE {
        VALUES ?p { ${values} }
        ?p p:P39 ?st . ?st ps:P39 ?pos .
        OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
      }`);
    for (const r of rows) {
      const q = v(r, 'p').split('/').pop();
      const label = v(r, 'posLabel');
      if (!label || /^Q\d+$/.test(label) || !/^[A-Z]/.test(label)) continue;
      out.get(q)?.careers.push({ office: label, start: dateOf(r, 'start'), end: dateOf(r, 'end') });
    }
  } catch (e) { console.warn(`  careers failed: ${e.message}`); }

  try {
    const rows = await sparql(`
      SELECT ?p ?eduLabel ?occLabel ?langLabel ?awardLabel WHERE {
        VALUES ?p { ${values} }
        OPTIONAL { ?p wdt:P69 ?edu } OPTIONAL { ?p wdt:P106 ?occ }
        OPTIONAL { ?p wdt:P1412 ?lang } OPTIONAL { ?p wdt:P166 ?award }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
      }`);
    const push = (arr, val) => {
      if (val && !/^Q\d+$/.test(val) && !arr.includes(val)) arr.push(val);
    };
    for (const r of rows) {
      const d = out.get(v(r, 'p').split('/').pop());
      if (!d) continue;
      const edu = v(r, 'eduLabel');
      if (edu && !/\b(high school|secondary school|gymnasium)\b/i.test(edu)) push(d.education, edu);
      push(d.occupations, v(r, 'occLabel'));
      push(d.languages, v(r, 'langLabel'));
      push(d.awards, v(r, 'awardLabel'));
    }
  } catch (e) { console.warn(`  attributes failed: ${e.message}`); }
  return out;
}

/** Previous holders of each institution office, latest first. */
async function officeHistories(posQids) {
  const out = new Map();
  const values = posQids.map((q) => `wd:${q}`).join(' ');
  try {
    const rows = await sparql(`
      SELECT ?pos ?holder ?holderLabel ?start ?end WHERE {
        VALUES ?pos { ${values} }
        ?holder p:P39 ?st . ?st ps:P39 ?pos .
        ?holder wdt:P31 wd:Q5 .
        ?st pq:P582 ?end .
        OPTIONAL { ?st pq:P580 ?start }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" }
      }`);
    for (const r of rows) {
      const pos = v(r, 'pos').split('/').pop();
      const name = v(r, 'holderLabel');
      if (!name || /^Q\d+$/.test(name)) continue;
      if (!out.has(pos)) out.set(pos, []);
      out.get(pos).push({ qid: v(r, 'holder').split('/').pop(), name, start: dateOf(r, 'start'), end: dateOf(r, 'end') });
    }
    for (const [k, list] of out) {
      list.sort((a, b) => (b.end ?? '').localeCompare(a.end ?? ''));
      const seen = new Set();
      out.set(k, list.filter((h) => !seen.has(h.qid) && seen.add(h.qid)).slice(0, 6));
    }
  } catch (e) { console.warn(`  office histories failed: ${e.message}`); }
  return out;
}

async function main() {
  console.log('querying institution leadership…');
  const labels = new Map(
    (await sparql(OFFICE_LABELS)).map((r) => [v(r, 'pos').split('/').pop(), v(r, 'posLabel')]),
  );
  const personSide = await sparql(PERSON_SIDE);
  const officeSide = await sparql(OFFICE_SIDE);
  console.log(`  person-side rows ${personSide.length}, office-side rows ${officeSide.length}`);

  // Person side wins; office side only fills offices it left empty.
  const byOffice = new Map();
  const deputies = new Map();
  const take = (rows, corroborated) => {
    for (const r of rows) {
      const posQid = v(r, 'pos').split('/').pop();
      if (!OFFICES[posQid]) continue;
      const name = v(r, 'personLabel');
      if (!name || /^Q\d+$/.test(name)) continue;
      const isDeputy = Boolean(DEPUTY_OFFICES[posQid]);
      if (!isDeputy) {
        if (!corroborated && byOffice.has(posQid)) continue;
        const existing = byOffice.get(posQid);
        if (existing && existing.qid !== v(r, 'person').split('/').pop()) continue;
      }
      const record = {
        posQid,
        qid: v(r, 'person').split('/').pop(),
        name,
        dob: dateOf(r, 'dob'),
        birthPlace: v(r, 'birthPlaceLabel'),
        citizenship: v(r, 'citLabel'),
        image: v(r, 'image'),
        website: v(r, 'website'),
        start: dateOf(r, 'start'),
        corroborated,
      };
      if (isDeputy) {
        if (!deputies.has(posQid)) deputies.set(posQid, []);
        const list = deputies.get(posQid);
        if (!list.some((x) => x.qid === record.qid)) list.push(record);
      } else {
        byOffice.set(posQid, record);
      }
    }
  };

  take(personSide, true);
  take(officeSide, false);

  // Drop claims a term ceiling rules out, and any with no start date at all —
  // an office whose holder cannot be dated is a claim with nothing behind it.
  for (const [posQid, h] of [...byOffice]) {
    const cap = MAX_TENURE_YEARS[posQid];
    if (!h.start) {
      console.log(`  dropped ${h.name} — ${labels.get(posQid) ?? posQid}: no start date on record`);
      byOffice.delete(posQid);
      continue;
    }
    const years = (Date.now() - new Date(h.start).getTime()) / (365.25 * 86400000);
    if (cap && years > cap) {
      console.log(
        `  dropped ${h.name} — ${labels.get(posQid) ?? posQid}: ${years.toFixed(1)}y exceeds the ${cap}y ceiling for this office`,
      );
      byOffice.delete(posQid);
    }
  }
  console.log(`  offices with a verified holder: ${byOffice.size} of ${Object.keys(OFFICES).length}`);

  // Resolve each multi-holder office to its current cohort.
  let cohortDropped = 0;
  for (const [posQid, list] of deputies) {
    const dated = list.filter((x) => x.start);
    if (!dated.length) { cohortDropped += list.length; continue; }
    const latest = dated.reduce((a, b) => (b.start > a.start ? b : a)).start;
    const cutoff = new Date(latest).getTime() - COHORT_WINDOW_MS;
    const keep = dated.filter((x) => new Date(x.start).getTime() >= cutoff);
    cohortDropped += list.length - keep.length;
    for (const k of keep) byOffice.set(`${posQid}|${k.qid}`, k);
  }
  if (cohortDropped) console.log(`  dropped ${cohortDropped} deputy claims outside the current cohort or undated`);

  const holders = [...byOffice.values()];
  console.log('enriching (careers, education, succession)…');
  const extras = await enrich(holders.map((h) => h.qid));
  const histories = await officeHistories([...byOffice.keys()]);
  const files = [...new Set(
    holders.filter((h) => h.image)
      .map((h) => decodeURIComponent(h.image.split('/Special:FilePath/')[1] ?? '').replace(/_/g, ' '))
      .filter(Boolean),
  )];
  console.log(`checking licences for ${files.length} portraits…`);
  const licences = await fetchLicences(files);

  fs.mkdirSync(PHOTO_DIR, { recursive: true });
  const records = [];
  let downloaded = 0, skipped = 0;

  for (const h of holders) {
    const [org, short] = OFFICES[h.posQid];
    const office = labels.get(h.posQid) ?? `Head of ${org}`;
    const slug = slugify(h.name);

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
          await new Promise((r) => setTimeout(r, 200));
        }
        downloaded++;
        photo = {
          src: `/people/${slug}.jpg`,
          width: meta.width,
          height: meta.height,
          alt: `Portrait of ${h.name}, ${office}`,
          licence: meta.licence,
          author: meta.author,
          sourceUrl: meta.sourceUrl,
        };
      } catch { skipped++; }
    } else if (file) skipped++;

    const extra = extras.get(h.qid);
    const fmt = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const bio = [];
    bio.push(
      h.start
        ? `${h.name} has served as ${office} since ${fmt(h.start)}.`
        : `${h.name} currently holds the office of ${office}.`,
    );
    bio.push(
      `The office leads ${org}, an international institution whose decisions reach beyond the borders of any single member state. Its holder is appointed through the organisation's own procedures rather than a national election, which is why the office appears in coverage of countries that had no vote in filling it.`,
    );
    const facts = [];
    if (h.dob) facts.push(h.birthPlace ? `born on ${fmt(h.dob)} in ${h.birthPlace}` : `born on ${fmt(h.dob)}`);
    if (h.citizenship && !/^Q\d+$/.test(h.citizenship)) facts.push(`a national of ${h.citizenship}`);
    if (facts.length) bio.push(`${h.name.split(' ')[0]} is ${joinList(facts)}.`);

    const first = h.name.split(' ')[0];
    const prior = (extra?.careers ?? [])
      .filter((c) => c.end && c.office !== office)
      .sort((a, b) => (b.end ?? '').localeCompare(a.end ?? ''))
      .slice(0, 4);
    if (prior.length) {
      const spans = prior.map((c) =>
        c.start && c.end ? `${c.office} (${c.start.slice(0, 4)}–${c.end.slice(0, 4)})` : c.office,
      );
      bio.push(`Earlier offices include ${joinList(spans)}.`);
    }
    const edu = (extra?.education ?? []).slice(0, 3);
    if (edu.length) bio.push(`${first} studied at ${joinList(edu)}.`);
    const occ = (extra?.occupations ?? []).filter((o) => !/politician/i.test(o)).slice(0, 3);
    if (occ.length) bio.push(`Outside this office, ${first}'s recorded background is ${joinList(occ)}.`);

    records.push({
      id: `person-${slug}`,
      name: h.name,
      fullName: h.name,
      slug,
      type: 'person',
      category: 'International Organizations',
      description: `${office}${h.start ? ` since ${new Date(h.start).getFullYear()}` : ''}.`,
      tags: ['international-organizations', short.toLowerCase().replace(/[^a-z]+/g, '-')].filter(Boolean),
      wikidataId: h.qid,
      ...(h.dob && (Date.now() - new Date(h.dob).getTime()) / (365.25 * 86400000) < 100
        ? { birthDate: h.dob }
        : {}),
      ...(h.birthPlace && !/^Q\d+$/.test(h.birthPlace) ? { birthPlace: h.birthPlace } : {}),
      ...(h.citizenship && !/^Q\d+$/.test(h.citizenship) ? { nationality: h.citizenship } : {}),
      ...(h.website ? { officialWebsite: h.website } : {}),
      country: org,
      ...(photo ? { photo } : {}),
      ...(extra?.education?.length ? { education: extra.education.slice(0, 4) } : {}),
      ...(extra?.occupations?.length ? { occupations: extra.occupations.slice(0, 4) } : {}),
      ...(extra?.languages?.length ? { languages: extra.languages.slice(0, 5) } : {}),
      ...(extra?.awards?.length ? { awards: extra.awards.slice(0, 5) } : {}),
      ...(histories.get(h.posQid)?.length
        ? {
            officeHistory: histories
              .get(h.posQid)
              .filter((x) => x.qid !== h.qid)
              .map((x) => ({
                name: x.name,
                ...(x.start ? { start: x.start } : {}),
                ...(x.end ? { end: x.end } : {}),
              })),
          }
        : {}),
      positions: [
        {
          office,
          officeType: 'international-organization',
          jurisdiction: org,
          ...(h.start ? { start: h.start } : {}),
        },
        // Prior public offices, so the career timeline is not a single row.
        ...(extra?.careers ?? [])
          .filter((c) => c.end && c.office !== office)
          .sort((a, b) => (b.end ?? '').localeCompare(a.end ?? ''))
          .slice(0, 6)
          .map((c) => ({
            office: c.office,
            officeType: 'other',
            jurisdiction: org,
            ...(c.start ? { start: c.start } : {}),
            end: c.end,
          })),
      ],
      biography: bio,
      sources: [
        ...(h.website ? [{ tier: 1, label: `${h.name} — official page`, url: h.website, retrieved: TODAY }] : []),
        { tier: 3, label: `Wikidata ${h.qid} — office and dates`, url: `https://www.wikidata.org/wiki/${h.qid}`, retrieved: TODAY },
        ...(photo ? [{ tier: 3, label: 'Wikimedia Commons — portrait file and licence terms', url: photo.sourceUrl, retrieved: TODAY }] : []),
      ],
      lastVerified: TODAY,
      verifiedBy: h.corroborated
        ? 'Automated sync — Wikidata, corroborated on both records (unreviewed)'
        : 'Automated sync — Wikidata, organisation record only (unreviewed)',
      nextReview: NEXT_REVIEW,
      reviewIntervalDays: 7,
      created_at: NOW,
      updated_at: NOW,
    });
  }

  // One person can lead only one of these institutions in this set; dedupe by slug.
  const bySlug = new Map();
  for (const r of records) if (!bySlug.has(r.slug)) bySlug.set(r.slug, r);
  const final = [...bySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug));

  if (!DRY) fs.writeFileSync(OUT, JSON.stringify(final, null, 1));
  console.log(`\nresult:`);
  console.log(`  records written : ${final.length}${DRY ? ' (dry run)' : ''}`);
  console.log(`  with portrait   : ${final.filter((r) => r.photo).length} (downloaded ${downloaded}, licence/fetch excluded ${skipped})`);
  console.log(`  corroborated    : ${final.filter((r) => /both records/.test(r.verifiedBy)).length}`);
  console.log(`  institutions    : ${new Set(final.map((r) => r.positions[0].jurisdiction)).size}`);
  for (const r of final) console.log(`    ${r.name.padEnd(28)} ${r.positions[0].office.slice(0, 52)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
