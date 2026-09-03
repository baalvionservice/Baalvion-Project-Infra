// Verifies every category accent clears WCAG AA against the page background.
//
// Run: node scripts/check-category-accents.mjs
//
// This exists because "pick a nice colour" is how accessible palettes quietly stop being
// accessible. The Tailwind values are resolved to hex here and checked numerically, so an
// accent added by eye fails the check rather than shipping.

const BACKGROUND = '#ffffff';      // --background: 0 0% 100%
const AA_TEXT = 4.5;

// Tailwind v3 palette values used by category-accent.ts.
const SHADES = {
  'red-700': '#b91c1c', 'pink-700': '#be185d', 'teal-700': '#0f766e',
  'purple-700': '#7e22ce', 'indigo-800': '#3730a3', 'emerald-800': '#065f46',
  'slate-700': '#334155', 'amber-800': '#92400e', 'orange-800': '#9a3412',
  'sky-800': '#075985', 'fuchsia-800': '#86198f', 'blue-700': '#1d4ed8',
  'violet-700': '#6d28d9', 'cyan-800': '#155e75',
  'lime-800': '#3f6212', 'stone-600': '#57534e', 'rose-800': '#9f1239',
  'purple-900': '#581c87',
};

const toLinear = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}
function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

let failed = 0;
console.log(`Category accents vs page background ${BACKGROUND} (AA text needs ${AA_TEXT}:1)\n`);
for (const [name, hex] of Object.entries(SHADES)) {
  const ratio = contrast(hex, BACKGROUND);
  const ok = ratio >= AA_TEXT;
  if (!ok) failed += 1;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(14)} ${hex}  ${ratio.toFixed(2)}:1`);
}
console.log(failed ? `\n${failed} accent(s) below AA` : '\nAll accents clear WCAG AA.');
process.exit(failed ? 1 : 0);
