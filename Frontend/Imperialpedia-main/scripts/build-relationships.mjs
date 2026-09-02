/**
 * Build the person-to-person edges the plan's graph depends on.
 *
 * Only 71 of 2,281 profiles linked to another person, which makes the knowledge
 * layer a set of pages rather than a graph. Every edge here is derived from
 * data already held — no new source, no new claim — and each carries a label
 * saying why the two are connected, because "Related: Some Name" is not
 * information.
 *
 * Edges, in the order they are offered to a profile:
 *   1. Succession   — predecessors and successors already on the record
 *   2. Government   — the head of government and head of state a minister serves under
 *   3. Cabinet      — other ministers in the same government
 *   4. Institution  — colleagues in the same international body
 *   5. Sector       — business leaders at the same company
 *
 * Existing relatedPeople survive: succession links were computed at ingestion
 * against verified predecessors and are better evidence than anything derived
 * here, so they are kept and merely topped up.
 *
 * Usage: node scripts/build-relationships.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'src/data/people');
const DRY = process.argv.includes('--dry-run');
const MAX_LINKS = 8;

const SYNC_FILES = [
  'generated.json', 'institutions.json', 'business.json', 'central-banks.json',
  'ministers.json', 'parliament.json', 'factbook.json',
];

const files = SYNC_FILES.filter((f) => fs.existsSync(path.join(DIR, f)));
const data = new Map(files.map((f) => [f, JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'))]));
const all = [...data.values()].flat();
const bySlug = new Map(all.map((p) => [p.slug, p]));

const current = (p) => (p.positions ?? []).filter((x) => !x.end);
const primary = (p) => current(p)[0] ?? p.positions?.[0];
const isoOf = (p) => primary(p)?.iso2;
const typeOf = (p) => primary(p)?.officeType;

/** Index by country, by institution, and by company. */
const byCountry = new Map();
const byInstitution = new Map();
const byCompany = new Map();
for (const p of all) {
  const iso = isoOf(p);
  if (iso) {
    if (!byCountry.has(iso)) byCountry.set(iso, []);
    byCountry.get(iso).push(p);
  }
  if (p.category === 'International Organizations') {
    const org = primary(p)?.jurisdiction;
    if (org) {
      if (!byInstitution.has(org)) byInstitution.set(org, []);
      byInstitution.get(org).push(p);
    }
  }
  if (p.category === 'Business') {
    for (const pos of current(p)) {
      const company = pos.jurisdiction;
      if (!company || company === 'Global') continue;
      if (!byCompany.has(company)) byCompany.set(company, []);
      byCompany.get(company).push(p);
    }
  }
}

/** Shorten an office for a link label: the name carries the weight. */
const shortOffice = (p) => {
  const o = primary(p)?.office ?? '';
  return o.length > 46 ? `${o.slice(0, 44)}…` : o;
};

let added = 0;
let touched = 0;
const counts = { succession: 0, government: 0, cabinet: 0, institution: 0, sector: 0 };

for (const p of all) {
  const links = [];
  const seen = new Set([p.slug]);
  const push = (target, label, kind) => {
    if (!target || seen.has(target.slug) || links.length >= MAX_LINKS) return;
    seen.add(target.slug);
    links.push({ href: `/people/${target.slug}`, label: `${label}: ${target.name}` });
    counts[kind]++;
  };

  // 1. Succession edges already verified at ingestion.
  for (const existing of p.relatedPeople ?? []) {
    const slug = existing.href?.replace('/people/', '');
    if (slug && bySlug.has(slug) && !seen.has(slug)) {
      seen.add(slug);
      links.push(existing);
      counts.succession++;
    }
  }

  const iso = isoOf(p);
  const kind = typeOf(p);
  const peers = iso ? byCountry.get(iso) ?? [] : [];

  // 2. Who a national official serves under.
  if (iso && kind !== 'head-of-state' && kind !== 'head-of-government') {
    push(peers.find((x) => typeOf(x) === 'head-of-government'), 'Head of government', 'government');
    push(peers.find((x) => typeOf(x) === 'head-of-state'), 'Head of state', 'government');
  }
  // A leader links to the other half of the executive.
  if (kind === 'head-of-government') push(peers.find((x) => typeOf(x) === 'head-of-state'), 'Head of state', 'government');
  if (kind === 'head-of-state') push(peers.find((x) => typeOf(x) === 'head-of-government'), 'Head of government', 'government');

  // 3. The rest of the cabinet, and the central bank.
  if (iso) {
    push(peers.find((x) => typeOf(x) === 'central-bank'), 'Central bank', 'cabinet');
    for (const peer of peers.filter((x) => typeOf(x) === 'cabinet-minister')) {
      push(peer, shortOffice(peer).replace(/\s*\(.*\)$/, ''), 'cabinet');
    }
  }

  // 4. Colleagues inside the same international body.
  if (p.category === 'International Organizations') {
    const org = primary(p)?.jurisdiction;
    for (const peer of byInstitution.get(org) ?? []) push(peer, shortOffice(peer), 'institution');
  }

  // 5. Business leaders at the same company.
  if (p.category === 'Business') {
    for (const pos of current(p)) {
      for (const peer of byCompany.get(pos.jurisdiction) ?? []) {
        push(peer, shortOffice(peer).replace(/,.*$/, ''), 'sector');
      }
    }
  }

  // Always write the recomputed list, including when it is empty. Guarding on
  // `links.length` left a profile holding its previous array after every link
  // in it had been invalidated — which is how a link to a deduplicated record
  // survived a rebuild.
  const before = p.relatedPeople?.length ?? 0;
  if (links.length) p.relatedPeople = links;
  else delete p.relatedPeople;
  if (links.length !== before) { added += links.length - before; touched++; }
}

if (!DRY) {
  for (const [file, records] of data) {
    fs.writeFileSync(path.join(DIR, file), JSON.stringify(records, null, 1));
  }
}

const withLinks = all.filter((p) => p.relatedPeople?.length).length;
console.log(`result:${DRY ? ' (dry run — nothing written)' : ''}`);
console.log(`  profiles with related people : ${withLinks}/${all.length}  ${Math.round((withLinks / all.length) * 100)}%`);
console.log(`  records touched              : ${touched}`);
console.log(`  net links added              : ${added}`);
console.log('  by kind                      :', Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(', '));
