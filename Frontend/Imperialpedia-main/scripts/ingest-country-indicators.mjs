/**
 * Country economic snapshot from the World Bank API — the official series,
 * latest non-empty value per country, with the vintage year kept so the page
 * can say which year a figure describes instead of implying it is live.
 *
 * Writes src/data/countries/indicators.json keyed by ISO 3166-1 alpha-2.
 * Usage: node scripts/ingest-country-indicators.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/countries/indicators.json');

const INDICATORS = {
  gdp: 'NY.GDP.MKTP.CD',
  gdpGrowth: 'NY.GDP.MKTP.KD.ZG',
  gdpPerCapita: 'NY.GDP.PCAP.CD',
  population: 'SP.POP.TOTL',
  inflation: 'FP.CPI.TOTL.ZG',
};

const out = {};
for (const [key, code] of Object.entries(INDICATORS)) {
  const url = `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&mrnev=1&per_page=400`;
  const json = await (await fetch(url)).json();
  let n = 0;
  for (const row of json[1] ?? []) {
    const iso2 = row.country?.id;
    if (!iso2 || iso2.length !== 2 || row.value == null) continue;
    out[iso2] ??= { name: row.country.value };
    out[iso2][key] = { value: row.value, year: row.date };
    n++;
  }
  console.log(`${key.padEnd(13)} ${n} countries`);
  await new Promise((r) => setTimeout(r, 300));
}

fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`\nwrote ${Object.keys(out).length} countries → ${path.relative(ROOT, OUT)}`);
