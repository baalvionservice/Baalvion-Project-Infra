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
  unemployment: 'SL.UEM.TOTL.ZS',
  exports: 'NE.EXP.GNFS.ZS',
  imports: 'NE.IMP.GNFS.ZS',
  fdi: 'BX.KLT.DINV.CD.WD',
  lifeExpectancy: 'SP.DYN.LE00.IN',
  urbanPopulation: 'SP.URB.TOTL.IN.ZS',
};

/** A decade of nominal GDP, for the trend narrative on each country page. */
const SERIES = { gdpSeries: 'NY.GDP.MKTP.CD' };

const out = {};
for (const [key, code] of Object.entries(INDICATORS)) {
  // `mrnev=1` is silently ignored on the /country/all collection — it returns
  // every year (44 pages) and the first page is a single aggregate repeated.
  // `mrv=1` is honoured there and yields one latest row per economy.
  const url = `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&mrv=1&per_page=500`;
  const json = await (await fetch(url)).json();
  let n = 0;
  for (const row of json[1] ?? []) {
    const iso2 = row.country?.id;
    if (!iso2 || iso2.length !== 2 || row.value == null) continue;
    out[iso2] ??= { name: row.country.value };
    out[iso2][key] = { value: row.value, year: row.date };
    n++;
  }
  // A low count can mean a genuinely sparse series or the pagination bug that
  // once silently reduced GDP to 7 countries — flag it, but don't abort the run
  // over an indicator that is simply not reported everywhere.
  console.log(`${key.padEnd(15)} ${n} countries${n < 100 ? '  ← sparse, check before relying on it' : ''}`);
  await new Promise((r) => setTimeout(r, 300));
}

// Decade-long series: one row per country per year, kept as a compact array so
// a page can describe the trend rather than assert a single snapshot.
for (const [key, code] of Object.entries(SERIES)) {
  const url = `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&date=2015:2025&per_page=20000`;
  const json = await (await fetch(url)).json();
  let n = 0;
  for (const row of json[1] ?? []) {
    const iso2 = row.country?.id;
    if (!iso2 || iso2.length !== 2 || row.value == null) continue;
    out[iso2] ??= { name: row.country.value };
    (out[iso2][key] ??= []).push({ year: row.date, value: row.value });
    n++;
  }
  for (const c of Object.values(out)) {
    if (c[key]) c[key].sort((a, b) => a.year.localeCompare(b.year));
  }
  console.log(`${key.padEnd(13)} ${n} data points`);
}

fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`\nwrote ${Object.keys(out).length} countries → ${path.relative(ROOT, OUT)}`);
