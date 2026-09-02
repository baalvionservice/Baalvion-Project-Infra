/**
 * Gap-fill: heads of state and government the Wikidata sync could not verify.
 *
 * Wikidata reaches 172 of 195 countries for head of state and 108 for head of
 * government once both sides of a claim are required to agree. The remainder is
 * a source limitation, not a query bug — relaxing the rule returns stale office
 * holders, so the gap has to be closed with a second source rather than a
 * looser query.
 *
 * The CIA World Factbook is that source: a work of the US government, so public
 * domain, and it states both offices with the date the holder took them. This
 * reads a JSON mirror of it and emits records only for the countries and roles
 * the Wikidata pass left empty — it never overwrites a verified record.
 *
 * Names arrive in the Factbook's own style ("Emmanuel MACRON", "Prime Minister
 * Xavier ESPOT ZAMORA"), so titles are stripped and the shouted surname is
 * recased before use.
 *
 * Writes src/data/people/factbook.json.
 * Usage: node scripts/ingest-factbook-leaders.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/people/factbook.json');
const DRY = process.argv.includes('--dry-run');
const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const TODAY = new Date().toISOString().slice(0, 10);
const NOW = new Date().toISOString();
const REVIEW_DAYS = 7;
const NEXT_REVIEW = new Date(Date.now() + REVIEW_DAYS * 86400_000).toISOString().slice(0, 10);

const BASE = 'https://raw.githubusercontent.com/factbook/factbook.json/master';
const TREE = 'https://api.github.com/repos/factbook/factbook.json/git/trees/master?recursive=1';

/**
 * The mirror addresses files by GEC code, not ISO 3166-1 alpha-2 — africa/ag.json
 * is Algeria, not Antigua and Barbuda. Guessing the path from an ISO code
 * therefore assigns one country's leader to another, so files are matched on the
 * country name inside each document instead.
 */
async function loadFactbook() {
  const tree = await (await fetch(TREE, { headers: UA })).json();
  const paths = (tree.tree ?? [])
    .map((x) => x.path)
    .filter((p) => /^[a-z-]+\/[a-z]{2}\.json$/.test(p) && !/^(world|oceans|antarctica)\//.test(p));
  const byName = new Map();
  let n = 0;
  for (const p of paths) {
    try {
      const doc = await (await fetch(`${BASE}/${p}`, { headers: UA })).json();
      const cn = doc?.Government?.['Country name'];
      const names = [
        cn?.['conventional short form']?.text,
        cn?.['conventional long form']?.text,
      ].filter(Boolean).map((s) => decode(s).replace(/\s+/g, ' ').trim());
      for (const nm of names) if (nm && nm !== 'none') byName.set(nm.toLowerCase(), doc);
      n++;
      if (n % 40 === 0) process.stdout.write(`\r  read ${n}/${paths.length}…`);
    } catch { /* skip a file that will not parse */ }
  }
  process.stdout.write(`\r  read ${n}/${paths.length} Factbook documents\n`);
  return byName;
}

/** Names our country records use that the Factbook words differently. */
const NAME_ALIASES = {
  'united states': 'united states',
  "people's republic of china": 'china',
  'russia': 'russia',
  'south korea': 'korea, south',
  'north korea': 'korea, north',
  'myanmar': 'burma',
  'czech republic': 'czechia',
  'ivory coast': "cote d'ivoire",
  'east timor': 'timor-leste',
  'cape verde': 'cabo verde',
  'the bahamas': 'bahamas',
  'the gambia': 'gambia',
  'republic of the congo': 'congo, republic of the',
  'democratic republic of the congo': 'congo, democratic republic of the',
  'eswatini': 'eswatini',
  'vatican city': 'holy see (vatican city)',
  'state of palestine': 'west bank',
  'north macedonia': 'north macedonia',
};

const countries = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/countries/countries.json'), 'utf8'));
const existing = ['generated.json', 'institutions.json', 'business.json']
  .filter((f) => fs.existsSync(path.join(ROOT, 'src/data/people', f)))
  .flatMap((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/people', f), 'utf8')));
const curated = fs
  .readdirSync(path.join(ROOT, 'src/data/people'))
  .filter((f) => f.endsWith('.json') && !['generated.json', 'institutions.json', 'business.json', 'factbook.json', 'ministers.json', 'parliament.json'].includes(f))
  .map((f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/people', f), 'utf8')));
const known = [...existing, ...curated];
const knownSlugs = new Set(known.map((p) => p.slug));

const HOS = /president|monarch|king|queen|emir|sultan|governor.general|head of state|supreme leader|captain regent|emperor|amir/i;
const HOG = /prime minister|chancellor|premier|taoiseach|head of government|chief minister|president of the government/i;

/** Which roles a country already has verified, so we only fill真 gaps. */
function filled(iso2) {
  const offices = known
    .flatMap((p) => (p.positions ?? []).filter((x) => x.iso2 === iso2 && !x.end).map((x) => x.office));
  return { hos: offices.some((o) => HOS.test(o)), hog: offices.some((o) => HOG.test(o)) };
}

const decode = (s) =>
  s
    .replace(/&([a-z])acute;/gi, (_, c) => ({ a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', y: 'ý', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' })[c] ?? c)
    .replace(/&([a-z])grave;/gi, (_, c) => ({ a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù' })[c] ?? c)
    .replace(/&([a-z])circ;/gi, (_, c) => ({ a: 'â', e: 'ê', i: 'î', o: 'ô', u: 'û' })[c] ?? c)
    .replace(/&([a-z])uml;/gi, (_, c) => ({ a: 'ä', e: 'ë', i: 'ï', o: 'ö', u: 'ü' })[c] ?? c)
    .replace(/&([a-z])tilde;/gi, (_, c) => ({ a: 'ã', n: 'ñ', o: 'õ' })[c] ?? c)
    .replace(/&ccedil;/gi, 'ç')
    .replace(/&amp;/g, '&')
    .replace(/&[a-z]+;/gi, '');

/** "Prime Minister Xavier ESPOT ZAMORA (since 16 May 2019)" → name + start. */
function parseHolder(raw) {
  if (!raw) return undefined;
  let text = decode(raw).replace(/\s+/g, ' ').trim();
  // Only the first named holder; collective presidencies list several. Split on
  // ';' and '/' but NOT on ' and ' — compound titles like "Crown Prince and
  // Prime Minister MUHAMMAD BIN SALMAN" would otherwise be truncated to the
  // title alone and published as if it were the person's name.
  text = text.split(/;| \/ /)[0].trim();

  const since = text.match(/since\s+(\d{1,2}\s+\w+\s+\d{4}|\w+\s+\d{4}|\d{4})/i)?.[1];
  let name = text.replace(/\([^)]*\)/g, '').trim();
  // Strip a leading office title — the office is recorded separately.
  // Strip every leading title, however many are chained together.
  const TITLE = /^(President|Prime Minister|Chancellor|King|Queen|Sultan|Emir|Amir|Grand Duke|Governor[- ]General|Captain Regent|Chairman|Chairperson|Premier|Taoiseach|Supreme Leader|Sheikh|Yang di-Pertuan(?: Agong)?|Acting|Interim|Co-Prince|Pope|Emperor|Head of State|Crown Prince|Prince|Princess|Minister of State|Duke|Grand Duke|Deputy|Vice[- ]President|Executive|and|of|the)\s+/i;
  for (let i = 0; i < 8 && TITLE.test(name); i++) name = name.replace(TITLE, '');
  name = name.replace(/\s*,.*$/, '').trim();
  if (!name || name.length < 3 || /^[^A-Za-z]/.test(name)) return undefined;

  // The Factbook shouts the surname of every real person it names. Text with no
  // shouted token is a title or a description that survived stripping, not a
  // name — reject rather than publish "Crown Prince" as somebody's name.
  if (!name.split(' ').some((w) => w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w))) {
    return undefined;
  }

  // The Factbook shouts surnames: "Emmanuel MACRON" → "Emmanuel Macron".
  // Recase the shouted surname, but leave regnal numerals alone (II must not
  // become "Ii") and recase each part of a hyphenated name (HANS-ADAM →
  // Hans-Adam, not Hans-adam).
  const ROMAN = /^(?:[IVXLC]+)$/;
  const recase = (w) =>
    w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w) && !ROMAN.test(w)
      ? w[0] + w.slice(1).toLowerCase()
      : w;
  const cased = name
    .split(' ')
    .map((w) => w.split('-').map(recase).join('-'))
    .join(' ');

  let start;
  if (since) {
    const d = new Date(since);
    if (!Number.isNaN(d.getTime())) start = d.toISOString().slice(0, 10);
  }
  return { name: cased, start };
}

const slugify = (n) =>
  n.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’.]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();

const fmt = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

async function main() {
  console.log('reading the CIA World Factbook mirror…');
  const byName = await loadFactbook();
  const lookup = (c) => {
    const direct = byName.get(c.name.toLowerCase());
    if (direct) return direct;
    const alias = NAME_ALIASES[c.name.toLowerCase()];
    return alias ? byName.get(alias) : undefined;
  };

  const records = [];
  const usedSlugs = new Set();
  let addedHos = 0, addedHog = 0, skipped = 0;

  for (const c of countries) {
    const fb = lookup(c);
    if (!fb) continue;
    const exec = fb.Government?.['Executive branch'];
    if (!exec) continue;
    const have = filled(c.iso2);

    const jobs = [
      !have.hos && { key: 'chief of state', role: 'head-of-state', label: `Head of State of ${c.name}` },
      !have.hog && { key: 'head of government', role: 'head-of-government', label: `Head of Government of ${c.name}` },
    ].filter(Boolean);

    for (const job of jobs) {
      const parsed = parseHolder(exec[job.key]?.text);
      if (!parsed) { skipped++; continue; }
      const slug = slugify(parsed.name);
      // Never shadow a verified profile, and never emit the same person twice.
      if (knownSlugs.has(slug) || usedSlugs.has(slug)) { skipped++; continue; }
      usedSlugs.add(slug);

      const office = `${job.label}`;
      const bio = [
        parsed.start
          ? `${parsed.name} has held the office of ${office} since ${fmt(parsed.start)}.`
          : `${parsed.name} holds the office of ${office}.`,
        `This record comes from the CIA World Factbook rather than the structured sync that produced most profiles here. Wikidata either had no verifiable entry for this office or its two sides disagreed, so the office is stated on the strength of a single source and is marked accordingly below.`,
        `${c.name} is covered in more depth on its own country page, including economy, currency and the other offices on file.`,
      ];

      records.push({
        id: `person-${slug}`,
        name: parsed.name,
        fullName: parsed.name,
        slug,
        type: 'person',
        category: 'World Leaders',
        description: `${office}${parsed.start ? ` since ${new Date(parsed.start).getFullYear()}` : ''}.`,
        tags: [c.iso2.toLowerCase(), 'world-leaders'],
        country: c.name,
        positions: [
          {
            office,
            officeType: job.role,
            jurisdiction: c.name,
            iso2: c.iso2,
            ...(parsed.start ? { start: parsed.start } : {}),
          },
        ],
        biography: bio,
        sources: [
          {
            tier: 1,
            label: `CIA World Factbook — ${c.name}, executive branch`,
            url: `https://www.cia.gov/the-world-factbook/countries/${c.name.toLowerCase().replace(/[^a-z]+/g, '-')}/`,
            retrieved: TODAY,
          },
        ],
        lastVerified: TODAY,
        // Single-source: say so rather than implying the same corroboration the
        // Wikidata records carry.
        verifiedBy: 'Automated sync — CIA World Factbook, single source (unreviewed)',
        nextReview: NEXT_REVIEW,
        reviewIntervalDays: REVIEW_DAYS,
        created_at: NOW,
        updated_at: NOW,
      });
      if (job.role === 'head-of-state') addedHos++; else addedHog++;
    }
  }

  records.sort((a, b) => a.slug.localeCompare(b.slug));
  if (!DRY) fs.writeFileSync(OUT, JSON.stringify(records, null, 1));

  console.log('\nresult:');
  console.log(`  records written    : ${records.length}${DRY ? ' (dry run)' : ''}`);
  console.log(`  heads of state     : +${addedHos}`);
  console.log(`  heads of government: +${addedHog}`);
  console.log(`  skipped            : ${skipped} (already covered, unparsable, or duplicate)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
