#!/usr/bin/env node
/**
 * Builds src/content/hs/hs2022.json from the public Harmonized System dataset
 * (https://github.com/datasets/harmonized-system, HS 2022, sourced from UN Comtrade,
 * licence ODC-PDDL-1.0).
 *
 * Usage: node scripts/build-hs-data.cjs <path to harmonized-system.csv>
 *
 * Output: { version, source, licence, chapters: [[code, text]], headings: [[code, text]],
 * subheadings: [[code, text]] }. Kept as arrays to keep the file small.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const src = process.argv[2];
if (!src) { console.error('Pass the path to harmonized-system.csv'); process.exit(1); }
const lines = fs.readFileSync(src, 'utf8').split(/\r?\n/).filter(Boolean);
const header = parseCsvLine(lines[0]);
const col = (n) => header.indexOf(n);
const [iCode, iDesc, iLevel] = [col('hscode'), col('description'), col('level')];
if ([iCode, iDesc, iLevel].some((i) => i < 0)) { console.error('Unexpected columns: ' + header); process.exit(1); }

const data = { version: 'HS 2022', source: 'UN Comtrade via github.com/datasets/harmonized-system', licence: 'ODC-PDDL-1.0', chapters: [], headings: [], subheadings: [] };
for (const line of lines.slice(1)) {
  const r = parseCsvLine(line);
  const code = r[iCode].trim();
  const text = r[iDesc].trim().replace(/\s+/g, ' ');
  // UN Comtrade adds 99 / 9999 / 999999 "commodities not specified"; not part of HS.
  if (!/^\d+$/.test(code) || !text || code.startsWith('99')) continue;
  if (code.length === 2) data.chapters.push([code, text]);
  else if (code.length === 4) data.headings.push([code, text]);
  else if (code.length === 6) data.subheadings.push([code, text]);
}
const out = path.join(__dirname, '..', 'src', 'content', 'hs', 'hs2022.json');
fs.writeFileSync(out, JSON.stringify(data) + '\n');
console.log(`chapters ${data.chapters.length}, headings ${data.headings.length}, subheadings ${data.subheadings.length} -> ${out}`);
