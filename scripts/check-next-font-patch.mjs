// Fails if Next is installed without the font-link patch (patches/next@*.patch), e.g. after a
// version bump: builds would then break at random when Google returns a link with no extension.
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(path.resolve('Frontend/research.baalvion.com/package.json'));
const next = path.dirname(require.resolve('next/package.json'));
const mock = path.join(mkdtempSync(path.join(tmpdir(), 'next-font-')), 'mock.cjs');
writeFileSync(mock, `module.exports = new Proxy({}, { get: () => "/* latin */\\n@font-face { font-family: 'Inter'; font-style: normal; font-weight: 400; src: url(https://fonts.gstatic.com/l/font?kit=abc) format('woff2'); unicode-range: U+0000-00FF; }" });`);
process.env.NEXT_FONT_GOOGLE_MOCKED_RESPONSES = mock;

const loader = require(path.join(next, 'dist/compiled/@next/font/dist/google/loader.js')).default;
try {
  await loader({ functionName: 'Inter', data: [{ weight: '400', subsets: ['latin'] }], emitFontFile: (_b, ext) => `/x.${ext}`, isDev: false, isServer: true, variableName: 'f' });
  console.log('Next font-link patch: applied');
} catch (error) {
  console.error(`Next font-link patch is missing (${error.message}). Recreate it for the installed Next version with "pnpm patch".`);
  process.exit(1);
}
