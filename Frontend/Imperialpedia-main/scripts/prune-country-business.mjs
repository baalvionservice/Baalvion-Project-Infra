/**
 * Re-check the companies already published against the classifier's current
 * rules and drop the ones that no longer qualify.
 *
 * The full ingestion takes hours against a rate-limited endpoint, and a
 * correction to what counts as a company does not need any of the data it
 * gathers — only the types of the few hundred entities already written. This
 * re-checks those and rewrites the file, recomputing the industry tallies from
 * whatever survives.
 *
 * Usage: node scripts/prune-country-business.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'src/data/countries/business.json');
const DRY = process.argv.includes('--dry-run');
const UA = { 'User-Agent': 'Imperialpedia-KnowledgeGraph/1.0 (mumbai.neverendservices@gmail.com)' };
const MAX_INDUSTRIES = 8;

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const qids = [...new Set(Object.values(data).flatMap((e) => (e.companies ?? []).map((c) => c.wikidataId)))];
  console.log(`${qids.length} published companies to re-check`);

  const typesOf = new Map();
  const allTypes = new Set();
  for (let i = 0; i < qids.length; i += 250) {
    const values = qids.slice(i, i + 250).map((q) => `wd:${q}`).join(' ');
    process.stdout.write(`\r  typing ${Math.min(i + 250, qids.length)}/${qids.length}…`);
    const rows = await sparql(`SELECT ?c ?type WHERE { VALUES ?c { ${values} } ?c wdt:P31 ?type }`);
    for (const r of rows) {
      const q = qidOf(r, 'c');
      const t = qidOf(r, 'type');
      if (!typesOf.has(q)) typesOf.set(q, []);
      typesOf.get(q).push(t);
      allTypes.add(t);
    }
    await sleep(300);
  }
  process.stdout.write('\n');

  const notTrading = new Set();
  const listed = new Set();
  const typeList = [...allTypes];
  for (let i = 0; i < typeList.length; i += 200) {
    const values = typeList.slice(i, i + 200).map((q) => `wd:${q}`).join(' ');
    const rows = await sparql(`
      SELECT ?t ?edu ?health ?charity ?listed WHERE {
        VALUES ?t { ${values} }
        BIND(EXISTS { ?t wdt:P279* wd:Q2385804 } AS ?edu)
        BIND(EXISTS { ?t wdt:P279* wd:Q16917 } AS ?health)
        BIND(EXISTS { ?t wdt:P279* wd:Q157031 } AS ?charity)
        BIND(EXISTS { ?t wdt:P279* wd:Q891723 } AS ?listed)
      }`);
    for (const r of rows) {
      const t = qidOf(r, 't');
      if (v(r, 'edu') === 'true' || v(r, 'health') === 'true' || v(r, 'charity') === 'true') notTrading.add(t);
      if (v(r, 'listed') === 'true') listed.add(t);
    }
    await sleep(300);
  }
  console.log(`  ${allTypes.size} distinct types; ${notTrading.size} non-trading, ${listed.size} listed`);

  const keep = (qid) => {
    const types = typesOf.get(qid) ?? [];
    return !(types.some((t) => notTrading.has(t)) && !types.some((t) => listed.has(t)));
  };

  let removed = 0;
  const dropped = [];
  for (const [iso, entry] of Object.entries(data)) {
    const before = entry.companies ?? [];
    const after = before.filter((c) => {
      if (keep(c.wikidataId)) return true;
      dropped.push(`${iso}  ${c.name}`);
      removed++;
      return false;
    });
    if (after.length === before.length) continue;
    entry.companies = after;

    // Industries were tallied across the country's whole candidate set; with
    // some of it gone the tally is recomputed from what is actually published.
    const tally = new Map();
    for (const c of after) for (const ind of c.industries ?? []) tally.set(ind, (tally.get(ind) ?? 0) + 1);
    entry.industries = [...tally.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, MAX_INDUSTRIES)
      .map(([n]) => n);
    entry.totalCompaniesFound = Math.max(0, (entry.totalCompaniesFound ?? after.length) - (before.length - after.length));
  }

  // A country left with nothing keeps its exchanges but loses its company list.
  for (const [iso, entry] of Object.entries(data)) {
    if (!entry.companies?.length && !entry.exchanges?.length && !entry.industries?.length) delete data[iso];
  }

  if (!DRY) fs.writeFileSync(FILE, JSON.stringify(data, null, 1));

  const isos = Object.keys(data);
  console.log(`\nresult:${DRY ? ' (dry run — nothing written)' : ''}`);
  console.log(`  removed              : ${removed}`);
  for (const d of dropped) console.log(`     ${d}`);
  console.log(`  companies remaining  : ${isos.reduce((n, i) => n + (data[i].companies?.length ?? 0), 0)}`);
  console.log(`  countries with them  : ${isos.filter((i) => data[i].companies?.length).length}/195`);
}

main().catch((e) => { console.error(e); process.exit(1); });
