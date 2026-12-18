// Builds public/borders.json: coastline + country border polylines (Natural Earth 110m via world-atlas, public domain).
import { readFileSync, writeFileSync } from "node:fs";
import { mesh } from "topojson-client";
const topo = JSON.parse(readFileSync("node_modules/world-atlas/countries-110m.json", "utf8"));
const lines = [];
const add = (m) => { for (const ln of m.coordinates) { const pts = ln.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]); lines.push(pts.flat()); } };
add(mesh(topo, topo.objects.countries, (a, b) => a !== b)); // borders
add(mesh(topo, topo.objects.countries, (a, b) => a === b)); // coastlines
writeFileSync("public/borders.json", JSON.stringify(lines));
console.log("polylines:", lines.length, "points:", lines.reduce((n, l) => n + l.length / 2, 0));
