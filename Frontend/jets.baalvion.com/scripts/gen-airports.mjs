// Builds public/airports.json from OurAirports (public domain): every airport with an IATA code and a runway of 3,000 ft or more.
// Row: [iata, name, city, countryCode, lat, lon, longestRunwayFt, elevationFt]
import { writeFileSync } from "node:fs";
const base = "https://davidmegginson.github.io/ourairports-data/";
function parse(t) { const rows = []; let r = [], f = "", q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ",") { r.push(f); f = ""; } else if (c === "\n") { r.push(f); rows.push(r); r = []; f = ""; } else if (c !== "\r") f += c; } return rows; }
const get = async (n) => parse(await (await fetch(base + n)).text());
const [ap, rw] = await Promise.all([get("airports.csv"), get("runways.csv")]);
const H = ap[0], g = (n) => H.indexOf(n), RH = rw[0], rg = (n) => RH.indexOf(n);
const rmax = {}; for (const r of rw.slice(1)) { if (r[rg("closed")] === "1") continue; const l = +r[rg("length_ft")] || 0; const id = r[rg("airport_ident")]; if (l > (rmax[id] || 0)) rmax[id] = l; }
const out = [];
for (const r of ap.slice(1)) {
  const iata = r[g("iata_code")], type = r[g("type")];
  if (!iata || !["large_airport", "medium_airport", "small_airport"].includes(type)) continue;
  const ft = rmax[r[g("ident")]] || 0; if (ft < 3000) continue;
  out.push([iata, r[g("name")], r[g("municipality")] || r[g("name")], r[g("iso_country")], +(+r[g("latitude_deg")]).toFixed(3), +(+r[g("longitude_deg")]).toFixed(3), ft, +r[g("elevation_ft")] || 0]);
}
writeFileSync("public/airports.json", JSON.stringify(out));
console.log("airports:", out.length, "India:", out.filter((a) => a[3] === "IN").length, "countries:", new Set(out.map((a) => a[3])).size);
