/**
 * Checks the leaders and official languages shown on country pages against Wikidata.
 *
 * Writes src/data/countries/audit-flags.json, which the country page applies:
 * a leader who has died, whose office has ended, or who is no longer the recorded
 * head of state or government is hidden. Nothing is added automatically.
 * Wikidata can itself be wrong, so every flag also goes to audit-report.csv for
 * an editor to confirm.
 *
 * Usage: node scripts/audit-country-leaders.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const UA = { 'User-Agent': 'research-script/1.0' };
const TODAY = new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  let last;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(url, { headers: { ...UA, Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
      if (res.ok) return await res.json();
      last = new Error(`HTTP ${res.status}`);
      const wait = Number(res.headers.get('retry-after'));
      await sleep(wait ? wait * 1000 : attempt * 8000);
    } catch (e) {
      last = e;
      await sleep(attempt * 8000);
    }
  }
  throw last;
}

async function entities(ids, props) {
  const out = {};
  for (let i = 0; i < ids.length; i += 45) {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&languages=en&props=${props}&ids=${ids.slice(i, i + 45).join('|')}`;
    Object.assign(out, (await getJson(url)).entities);
    process.stdout.write(`\r  fetched ${Math.min(i + 45, ids.length)}/${ids.length} ${props}   `);
    await sleep(1500);
  }
  process.stdout.write('\n');
  return out;
}

const countries = read('src/data/countries/countries.json');
const qidBySlug = new Map();
for (const file of fs.readdirSync(path.join(ROOT, 'src/data/people'))) {
  const data = read(`src/data/people/${file}`);
  for (const p of Array.isArray(data) ? data : [data]) {
    if (p.wikidataId && !qidBySlug.has(p.slug)) qidBySlug.set(p.slug, p.wikidataId);
  }
}

// Hand-added office holders are checked on the same terms as synced ones.
const additions = read('src/data/countries/leader-additions.json');
for (const c of countries) {
  const extra = additions[c.iso2] ?? [];
  // A hand-added entry replaces the synced one for the same person, as on the page.
  c.leaders = [...(c.leaders ?? []).filter((l) => !extra.some((a) => a.slug === l.slug)), ...extra];
}
const leaders = countries.flatMap((c) => (c.leaders ?? []).map((l) => ({ ...l, country: c, qid: qidBySlug.get(l.slug) })));
console.log(`checking ${leaders.length} leader entries on ${countries.length} country pages`);

const people = await entities([...new Set(leaders.map((l) => l.qid).filter(Boolean))], 'claims');
const claims = (e, p) => (e?.claims?.[p] ?? []).filter((c) => c.rank !== 'deprecated');
const dateOf = (snak) => snak?.datavalue?.value?.time?.slice(1, 11);
const positionIds = new Set();
for (const person of Object.values(people)) {
  for (const c of claims(person, 'P39')) {
    const id = c.mainsnak?.datavalue?.value?.id;
    if (id) positionIds.add(id);
  }
}
const positions = await entities([...positionIds], 'labels');
const norm = (s) => (s ?? '').toLowerCase().replace(/\b(of|the|for|and)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/** Current heads of state and government and official languages, keyed by ISO code. */
const query = `SELECT ?iso ?prop ?value ?valueLabel WHERE {
  ?country wdt:P297 ?iso .
  VALUES ?prop { wdt:P35 wdt:P6 wdt:P37 }
  ?country ?prop ?value .
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
const rows = (await getJson(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`)).results.bindings;
const current = {};
for (const row of rows) {
  const iso = row.iso.value;
  const prop = row.prop.value.split('/').pop();
  const entry = (current[iso] ??= { P35: new Map(), P6: new Map(), P37: new Map() });
  entry[prop].set(row.value.value.split('/').pop(), row.valueLabel.value);
}

/**
 * 'hide' needs hard evidence about the term shown on the page. Wikidata often holds a
 * person's earlier terms but not the current one, so an old end date proves nothing.
 */
function verdict(leader) {
  const person = people[leader.qid];
  if (!person) return { status: 'unchecked', reason: 'no Wikidata record' };
  const died = dateOf(claims(person, 'P570')[0]?.mainsnak);
  if (died) return { status: 'hide', reason: `died ${died}` };

  const held = claims(person, 'P39');
  const byName = held.filter((c) => norm(positions[c.mainsnak?.datavalue?.value?.id]?.labels?.en?.value) === norm(leader.office));
  const matched = byName.length ? byName : held.filter((c) => leader.start && dateOf(c.qualifiers?.P580?.[0]) === leader.start);
  const open = matched.some((c) => !c.qualifiers?.P582);
  // An end date on or after the start shown on the page refers to this term (or a later one).
  const ended = open
    ? undefined
    : matched
        .map((c) => dateOf(c.qualifiers?.P582?.[0]))
        .filter((d) => d && leader.start && d >= leader.start && d <= TODAY)
        .sort()
        .pop();

  const heads = { 'head-of-state': current[leader.country.iso2]?.P35, 'head-of-government': current[leader.country.iso2]?.P6 }[leader.officeType];
  if (heads?.size) {
    if (heads.has(leader.qid)) return { status: 'ok', reason: '' };
    const names = [...heads.values()].join(' / ');
    // A head of state or government is hidden only when both signals agree.
    if (ended) return { status: 'hide', reason: `office ended ${ended}; Wikidata records ${names}` };
    return { status: 'check', reason: `Wikidata records ${names} in this role` };
  }
  if (ended) return { status: 'hide', reason: `office ended ${ended}` };
  if (open) return { status: 'ok', reason: '' };
  if (matched.length) return { status: 'check', reason: 'Wikidata shows an ended or undated term' };
  return { status: 'unchecked', reason: 'office could not be matched' };
}

const flags = {};
const report = [['country', 'leader', 'office', 'saved start', 'result', 'reason']];
const tally = { ok: 0, hide: 0, check: 0, unchecked: 0 };
/** When the current head of government (or of state) took office, from the saved record. */
function governmentSince(country) {
  const list = country.leaders ?? [];
  // The latest start wins, so a replaced leader still on record does not set the date.
  const latest = (type) => list.filter((l) => l.officeType === type && l.start).map((l) => l.start).sort().pop();
  return latest('head-of-government') ?? latest('head-of-state');
}

for (const leader of leaders) {
  let { status, reason } = verdict(leader);
  // Wikidata often never closes a departed minister's term. A minister older than the
  // current government may well still serve, so this only asks an editor to look.
  const since = governmentSince(leader.country);
  if (status === 'ok' && leader.officeType === 'cabinet-minister' && since && leader.start && leader.start < since) {
    status = 'check';
    reason = `appointed ${leader.start}, before the current government took office (${since})`;
  }
  tally[status]++;
  if (status !== 'ok') report.push([leader.country.name, leader.name, leader.office, leader.start ?? '', status, reason]);
  if (status === 'hide') ((flags[leader.country.iso2] ??= {}).hide ??= []).push(leader.slug);
}

let languageFixes = 0;
let languageHidden = 0;
for (const country of countries) {
  const languages = [...(current[country.iso2]?.P37.values() ?? [])].filter((l) => !/^Q\d+$/.test(l)).sort();
  if (!languages.length) continue;
  const saved = String(country.official_language);
  if (languages.length === 1) {
    if (languages[0].toLowerCase() === saved.toLowerCase()) continue;
    (flags[country.iso2] ??= {}).language = languages[0];
    languageFixes++;
    report.push([country.name, '', 'official language', '', 'changed', `${saved} -> ${languages[0]}`]);
  } else {
    // Several are recorded and the lists are not reliable enough to print, so the row is left out.
    (flags[country.iso2] ??= {}).language = null;
    languageHidden++;
    report.push([country.name, '', 'official language', '', 'check', `shown "${saved}"; Wikidata lists ${languages.join(' / ')}`]);
  }
}

const csv = report.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`).join(',')).join('\n');
fs.writeFileSync(path.join(ROOT, 'src/data/countries/audit-flags.json'), `${JSON.stringify({ checked: TODAY, countries: flags }, null, 1)}\n`);
fs.writeFileSync(path.join(ROOT, 'audit-report.csv'), `${csv}\n`);

console.log(`\n  confirmed      : ${tally.ok}`);
console.log(`  hidden         : ${tally.hide}`);
console.log(`  for an editor  : ${tally.check}`);
console.log(`  could not check: ${tally.unchecked}`);
console.log(`  languages corrected: ${languageFixes}, left out: ${languageHidden}`);
console.log('  details in audit-report.csv');
