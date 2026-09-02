/**
 * Phases 6-7 — business leaders, and investors/economists.
 *
 * The plan says not to attempt every CEO on earth, so "globally significant" is
 * defined by two independent, checkable signals rather than editorial taste:
 * membership of a major equity index (S&P 500, FTSE 100, DAX, CAC 40, Nikkei
 * 225), or annual revenue above $50bn. A company qualifying on either is in
 * scope; everything else is not, and the page says so.
 *
 * Phase 7 uses the same principle. "Notable investor" is not a judgement call
 * here: it means a living Nobel Memorial Prize laureate in economics, or a
 * person recorded as an investor/financier whose net worth is on file — a
 * documented figure rather than a reputation.
 *
 * Roles are queried separately because the combined UNION times out on the
 * public endpoint (504). Current-only for CEO and chair; founders are a
 * historical fact and carry no end date.
 *
 * Writes src/data/people/business.json.
 * Usage: node scripts/ingest-business.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/people/business.json');
const PHOTO_DIR = path.join(ROOT, 'public/people');
const DRY = process.argv.includes('--dry-run');

const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const TODAY = new Date().toISOString().slice(0, 10);
const NOW = new Date().toISOString();
/** Corporate leadership changes less abruptly than political office. */
const REVIEW_DAYS = 30;
const NEXT_REVIEW = new Date(Date.now() + REVIEW_DAYS * 86400_000).toISOString().slice(0, 10);
const LICENCE_OK = /public domain|pdm|cc0|^cc by(?!-nc)|godl|^attribution$|no restrictions/i;

/** Scope: index membership OR revenue over $50bn. Either qualifies. */
const SIGNIFICANT = `
  { VALUES ?idx { wd:Q242345 wd:Q655412 wd:Q157646 wd:Q1105210 wd:Q193038 } ?c wdt:P361 ?idx }
  UNION { ?c wdt:P2139 ?rev . FILTER(?rev > 50000000000) }`;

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
const joinList = (a) => (a.length <= 1 ? a[0] ?? '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const named = (s) => s && !/^Q\d+$/.test(s);

const PERSON_FIELDS = `
  OPTIONAL { ?p wdt:P569 ?dob } OPTIONAL { ?p wdt:P19 ?birthPlace }
  OPTIONAL { ?p wdt:P18 ?image } OPTIONAL { ?p wdt:P856 ?website }
  OPTIONAL { ?p wdt:P27 ?cit } OPTIONAL { ?p wdt:P2218 ?worth }`;

const ROLE_QUERIES = {
  ceo: `SELECT ?p ?pLabel ?cLabel ?start ?dob ?birthPlaceLabel ?image ?website ?citLabel ?worth WHERE {
    ${SIGNIFICANT}
    ?c p:P169 ?st . ?st ps:P169 ?p . FILTER NOT EXISTS { ?st pq:P582 ?e }
    ?p wdt:P31 wd:Q5 . FILTER NOT EXISTS { ?p wdt:P570 ?d }
    OPTIONAL { ?st pq:P580 ?start } ${PERSON_FIELDS}
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" } }`,
  chair: `SELECT ?p ?pLabel ?cLabel ?start ?dob ?birthPlaceLabel ?image ?website ?citLabel ?worth WHERE {
    ${SIGNIFICANT}
    ?c p:P488 ?st . ?st ps:P488 ?p . FILTER NOT EXISTS { ?st pq:P582 ?e }
    ?p wdt:P31 wd:Q5 . FILTER NOT EXISTS { ?p wdt:P570 ?d }
    OPTIONAL { ?st pq:P580 ?start } ${PERSON_FIELDS}
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" } }`,
  founder: `SELECT ?p ?pLabel ?cLabel ?dob ?birthPlaceLabel ?image ?website ?citLabel ?worth WHERE {
    ${SIGNIFICANT}
    ?c wdt:P112 ?p .
    ?p wdt:P31 wd:Q5 . FILTER NOT EXISTS { ?p wdt:P570 ?d }
    ${PERSON_FIELDS}
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" } }`,
};

/** Phase 7. A prize or a documented net worth — not a reputation. */
const FINANCE_QUERIES = {
  nobel: `SELECT ?p ?pLabel ?dob ?birthPlaceLabel ?image ?website ?citLabel ?worth ?awardYear WHERE {
    ?p p:P166 ?ast . ?ast ps:P166 wd:Q47170 .
    ?p wdt:P31 wd:Q5 . FILTER NOT EXISTS { ?p wdt:P570 ?d }
    OPTIONAL { ?ast pq:P585 ?awardYear } ${PERSON_FIELDS}
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" } }`,
  investor: `SELECT ?p ?pLabel ?dob ?birthPlaceLabel ?image ?website ?citLabel ?worth WHERE {
    VALUES ?occ { wd:Q557880 wd:Q1979607 }
    ?p wdt:P106 ?occ . ?p wdt:P31 wd:Q5 .
    FILTER NOT EXISTS { ?p wdt:P570 ?d }
    ?p wdt:P2218 ?worth . FILTER(?worth > 1000000000)
    ${PERSON_FIELDS}
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" } }`,
};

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

async function enrich(qids) {
  const out = new Map(qids.map((q) => [q, { careers: [], education: [], occupations: [], languages: [], awards: [] }]));
  for (let i = 0; i < qids.length; i += 60) {
    const values = qids.slice(i, i + 60).map((q) => `wd:${q}`).join(' ');
    process.stdout.write(`\r  enriching ${Math.min(i + 60, qids.length)}/${qids.length}…`);
    try {
      const rows = await sparql(`SELECT ?p ?posLabel ?start ?end WHERE {
        VALUES ?p { ${values} }
        ?p p:P39 ?st . ?st ps:P39 ?pos .
        OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" } }`);
      for (const r of rows) {
        const label = v(r, 'posLabel');
        if (!named(label) || !/^[A-Z]/.test(label)) continue;
        out.get(v(r, 'p').split('/').pop())?.careers.push({
          office: label, start: dateOf(r, 'start'), end: dateOf(r, 'end'),
        });
      }
    } catch (e) { console.warn(`\n  careers failed: ${e.message}`); }
    try {
      const rows = await sparql(`SELECT ?p ?eduLabel ?occLabel ?langLabel ?awardLabel WHERE {
        VALUES ?p { ${values} }
        OPTIONAL { ?p wdt:P69 ?edu } OPTIONAL { ?p wdt:P106 ?occ }
        OPTIONAL { ?p wdt:P1412 ?lang } OPTIONAL { ?p wdt:P166 ?award }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" } }`);
      const push = (arr, val) => { if (named(val) && !arr.includes(val)) arr.push(val); };
      for (const r of rows) {
        const d = out.get(v(r, 'p').split('/').pop());
        if (!d) continue;
        const edu = v(r, 'eduLabel');
        if (named(edu) && !/\b(high school|secondary school|gymnasium)\b/i.test(edu)) push(d.education, edu);
        push(d.occupations, v(r, 'occLabel'));
        push(d.languages, v(r, 'langLabel'));
        push(d.awards, v(r, 'awardLabel'));
      }
    } catch (e) { console.warn(`\n  attributes failed: ${e.message}`); }
    await new Promise((r) => setTimeout(r, 300));
  }
  process.stdout.write('\n');
  return out;
}

const usd = (n) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(n);

/**
 * People already published by an earlier sync. A head of state who is also a
 * billionaire belongs on their political record — leading their page with
 * "Investor" instead of "President" would be accurate about the wrong thing —
 * so the political and institutional syncs win by construction rather than by
 * whichever file the loader happens to read first.
 */
function alreadyPublished() {
  const out = new Set();
  for (const f of ['generated.json', 'institutions.json']) {
    const file = path.join(ROOT, 'src/data/people', f);
    if (!fs.existsSync(file)) continue;
    for (const r of JSON.parse(fs.readFileSync(file, 'utf8'))) {
      if (r.wikidataId) out.add(r.wikidataId);
      if (r.slug) out.add(r.slug);
    }
  }
  // Curated profiles live as individual files.
  for (const f of fs.readdirSync(path.join(ROOT, 'src/data/people'))) {
    if (!f.endsWith('.json') || ['generated.json', 'institutions.json', 'business.json', 'factbook.json', 'ministers.json', 'parliament.json'].includes(f)) continue;
    const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/people', f), 'utf8'));
    if (r.wikidataId) out.add(r.wikidataId);
    if (r.slug) out.add(r.slug);
  }
  return out;
}

async function main() {
  const published = alreadyPublished();
  console.log(`  ${published.size / 2 | 0} people already covered by earlier syncs`);
  const holders = new Map(); // qid → record under construction

  const absorb = (rows, role, category) => {
    for (const r of rows) {
      const qid = v(r, 'p').split('/').pop();
      const name = v(r, 'pLabel');
      if (!named(name)) continue;
      const org = v(r, 'cLabel');
      if (!holders.has(qid)) {
        holders.set(qid, {
          qid, name, roles: [], category,
          dob: dateOf(r, 'dob'), birthPlace: v(r, 'birthPlaceLabel'),
          citizenship: v(r, 'citLabel'), image: v(r, 'image'), website: v(r, 'website'),
          worth: v(r, 'worth') ? Number(v(r, 'worth')) : undefined,
          awardYear: v(r, 'awardYear')?.slice(0, 4),
        });
      }
      const h = holders.get(qid);
      // Business leadership outranks a finance label when someone is both.
      if (category === 'Business') h.category = 'Business';
      if (org && named(org) && !h.roles.some((x) => x.role === role && x.org === org)) {
        h.roles.push({ role, org, start: dateOf(r, 'start') });
      } else if (!org && !h.roles.length) {
        h.roles.push({ role, org: undefined });
      }
    }
  };

  console.log('querying business leadership…');
  for (const [role, q] of Object.entries(ROLE_QUERIES)) {
    const rows = await sparql(q);
    absorb(rows, role, 'Business');
    console.log(`  ${role.padEnd(8)} rows ${rows.length}`);
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log('querying investors and economists…');
  for (const [role, q] of Object.entries(FINANCE_QUERIES)) {
    const rows = await sparql(q);
    absorb(rows, role, 'Finance & Markets');
    console.log(`  ${role.padEnd(8)} rows ${rows.length}`);
    await new Promise((r) => setTimeout(r, 400));
  }

  const before = holders.size;
  for (const qid of [...holders.keys()]) if (published.has(qid)) holders.delete(qid);
  const list = [...holders.values()].filter((h) => h.roles.length && !published.has(slugify(h.name)));
  console.log(`  distinct people: ${list.length} (${before - list.length} already covered by an earlier phase)`);

  console.log('enriching…');
  const extras = await enrich(list.map((h) => h.qid));

  const files = [...new Set(
    list.filter((h) => h.image)
      .map((h) => decodeURIComponent(h.image.split('/Special:FilePath/')[1] ?? '').replace(/_/g, ' '))
      .filter(Boolean),
  )];
  console.log(`checking licences for ${files.length} portraits…`);
  const licences = await fetchLicences(files);

  fs.mkdirSync(PHOTO_DIR, { recursive: true });
  const records = [];
  let downloaded = 0, skipped = 0;
  const usedSlugs = new Set();

  const ROLE_LABEL = { ceo: 'Chief Executive Officer', chair: 'Chairperson', founder: 'Founder' };
  const fmt = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  for (const h of list) {
    let slug = slugify(h.name);
    if (usedSlugs.has(slug)) continue; // ambiguous name — skip rather than guess
    usedSlugs.add(slug);
    const extra = extras.get(h.qid);

    // Primary role: a current company office beats a founder credit or a prize.
    const ordered = [...h.roles].sort((a, b) => {
      const rank = { ceo: 0, chair: 1, founder: 2, investor: 3, nobel: 4 };
      return (rank[a.role] ?? 9) - (rank[b.role] ?? 9);
    });
    const primary = ordered[0];
    const office =
      primary.role === 'nobel'
        ? `Nobel Memorial Prize in Economic Sciences${h.awardYear ? ` (${h.awardYear})` : ''}`
        : primary.role === 'investor'
          ? 'Investor'
          : `${ROLE_LABEL[primary.role]}, ${primary.org}`;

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
          alt: `Portrait of ${h.name}, ${office}`,
          licence: meta.licence, author: meta.author, sourceUrl: meta.sourceUrl,
        };
      } catch { skipped++; }
    } else if (file) skipped++;

    const first = h.name.split(' ')[0];
    const bio = [];
    const current = ordered.filter((r) => r.role === 'ceo' || r.role === 'chair');
    if (current.length) {
      bio.push(
        `${h.name} is ${joinList(current.map((r) => `${ROLE_LABEL[r.role]} of ${r.org}`))}${primary.start ? `, a role held since ${fmt(primary.start)}` : ''}.`,
      );
    } else if (primary.role === 'nobel') {
      bio.push(
        `${h.name} was awarded the Nobel Memorial Prize in Economic Sciences${h.awardYear ? ` in ${h.awardYear}` : ''}.`,
      );
    } else if (primary.role === 'founder') {
      bio.push(`${h.name} founded ${joinList(ordered.filter((r) => r.role === 'founder').map((r) => r.org))}.`);
    } else {
      bio.push(`${h.name} is recorded as an investor.`);
    }

    const founded = ordered.filter((r) => r.role === 'founder' && r.org);
    if (founded.length && current.length) {
      bio.push(`${first} founded ${joinList(founded.map((r) => r.org))}.`);
    }

    bio.push(
      h.category === 'Business'
        ? `Companies enter this set on a checkable threshold rather than editorial judgement: membership of a major equity index, or annual revenue above $50 billion. The office is recorded with the dates it has been held, and closes rather than disappears when the holder changes.`
        : `Inclusion here rests on a documented signal rather than reputation — a Nobel Memorial Prize in Economic Sciences, or a net worth recorded in public sources. Both are stated with their source below.`,
    );

    const facts = [];
    if (h.dob) facts.push(h.birthPlace && named(h.birthPlace) ? `born on ${fmt(h.dob)} in ${h.birthPlace}` : `born on ${fmt(h.dob)}`);
    if (named(h.citizenship)) facts.push(`a national of ${h.citizenship}`);
    if (facts.length) bio.push(`${first} is ${joinList(facts)}.`);
    if (h.worth) {
      bio.push(
        `Net worth is recorded at ${usd(h.worth)}. Wealth estimates are inherently approximate — they move with markets and with the valuation method used — so this is a sourced figure rather than a precise one.`,
      );
    }

    const prior = (extra?.careers ?? [])
      .filter((c) => c.end)
      .sort((a, b) => (b.end ?? '').localeCompare(a.end ?? ''))
      .slice(0, 4);
    if (prior.length) {
      bio.push(`Earlier roles include ${joinList(prior.map((c) => (c.start && c.end ? `${c.office} (${c.start.slice(0, 4)}–${c.end.slice(0, 4)})` : c.office)))}.`);
    }
    const edu = (extra?.education ?? []).slice(0, 3);
    if (edu.length) bio.push(`${first} studied at ${joinList(edu)}.`);
    const occ = (extra?.occupations ?? []).filter((o) => !/businessperson|entrepreneur/i.test(o)).slice(0, 3);
    if (occ.length) bio.push(`Recorded occupations beyond this role include ${joinList(occ)}.`);

    records.push({
      id: `person-${slug}`,
      name: h.name, fullName: h.name, slug, type: 'person',
      category: h.category,
      description: office + '.',
      tags: [h.category.toLowerCase().replace(/[^a-z]+/g, '-'), primary.role],
      wikidataId: h.qid,
      ...(h.dob && (Date.now() - new Date(h.dob).getTime()) / (365.25 * 86400000) < 100 ? { birthDate: h.dob } : {}),
      ...(named(h.birthPlace) ? { birthPlace: h.birthPlace } : {}),
      ...(named(h.citizenship) ? { nationality: h.citizenship } : {}),
      ...(h.website ? { officialWebsite: h.website } : {}),
      country: named(h.citizenship) ? h.citizenship : (primary.org ?? 'Global'),
      ...(photo ? { photo } : {}),
      ...(extra?.education?.length ? { education: extra.education.slice(0, 4) } : {}),
      ...(extra?.occupations?.length ? { occupations: extra.occupations.slice(0, 4) } : {}),
      ...(extra?.languages?.length ? { languages: extra.languages.slice(0, 5) } : {}),
      ...(extra?.awards?.length ? { awards: extra.awards.slice(0, 5) } : {}),
      positions: [
        {
          office,
          officeType: 'business',
          jurisdiction: primary.org ?? (h.category === 'Business' ? 'Global' : 'Economics'),
          ...(primary.start ? { start: primary.start } : {}),
        },
        ...ordered.slice(1).filter((r) => r.org).map((r) => ({
          office: r.role === 'founder' ? `Founder, ${r.org}` : `${ROLE_LABEL[r.role] ?? r.role}, ${r.org}`,
          officeType: 'business',
          jurisdiction: r.org,
          ...(r.start ? { start: r.start } : {}),
        })),
        ...prior.map((c) => ({
          office: c.office, officeType: 'other',
          jurisdiction: primary.org ?? 'Global',
          ...(c.start ? { start: c.start } : {}), end: c.end,
        })),
      ],
      biography: bio,
      sources: [
        ...(h.website ? [{ tier: 1, label: `${h.name} — official page`, url: h.website, retrieved: TODAY }] : []),
        { tier: 3, label: `Wikidata ${h.qid} — roles, dates${h.worth ? ', net worth' : ''}`, url: `https://www.wikidata.org/wiki/${h.qid}`, retrieved: TODAY },
        ...(photo ? [{ tier: 3, label: 'Wikimedia Commons — portrait file and licence terms', url: photo.sourceUrl, retrieved: TODAY }] : []),
      ],
      lastVerified: TODAY,
      verifiedBy: 'Automated sync — Wikidata (unreviewed)',
      nextReview: NEXT_REVIEW,
      reviewIntervalDays: REVIEW_DAYS,
      created_at: NOW, updated_at: NOW,
    });
  }

  records.sort((a, b) => a.slug.localeCompare(b.slug));
  if (!DRY) fs.writeFileSync(OUT, JSON.stringify(records, null, 1));

  console.log('\nresult:');
  console.log(`  records written : ${records.length}${DRY ? ' (dry run)' : ''}`);
  console.log(`  business        : ${records.filter((r) => r.category === 'Business').length}`);
  console.log(`  finance/markets : ${records.filter((r) => r.category === 'Finance & Markets').length}`);
  console.log(`  with portrait   : ${records.filter((r) => r.photo).length} (downloaded ${downloaded}, excluded ${skipped})`);
  console.log(`  with net worth  : ${records.filter((r) => /Net worth/.test(r.biography.join(' '))).length}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
