// Builds public/land.json: lon/lat points on land (Natural Earth 110m via world-atlas, public domain).
import { readFileSync, writeFileSync } from "node:fs";
import { feature } from "topojson-client";
import { geoContains } from "d3-geo";
const topo = JSON.parse(readFileSync("node_modules/world-atlas/land-110m.json", "utf8"));
const land = feature(topo, topo.objects.land);
const out = [];
for (let lat = -58; lat <= 84; lat += 1.2) {
  const step = 1.2 / Math.max(0.25, Math.cos((lat * Math.PI) / 180));
  for (let lon = -180; lon < 180; lon += step)
    if (geoContains(land, [lon, lat])) out.push(+lon.toFixed(2), +lat.toFixed(2));
}
writeFileSync("public/land.json", JSON.stringify(out));
console.log("points:", out.length / 2);
