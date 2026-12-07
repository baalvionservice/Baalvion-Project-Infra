// Writes one HTML file per public page so crawlers get content, a title and a canonical without
// running JavaScript. The browser bundle then renders over it as before.
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { render, PUBLIC_PAGES, SITE_URL } = await import(pathToFileURL(resolve('dist-ssr/prerender.js')).href);
const template = readFileSync('dist/index.html', 'utf8');

// Tags the page supplies itself; leaving the template's copies would give every page two.
const stripped = template
  .replace(/<title>[\s\S]*?<\/title>/, '')
  .replace(/<meta\s+(name="description"|property="og:(title|description|url|type|image)"|name="twitter:(card|title|description|image)")[^>]*>/g, '')
  .replace(/<link\s+rel="canonical"[^>]*>/, '');

const write = (file, content) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
};

// Used for the screens that only exist in the browser.
write('dist/app-shell.html', template
  .replace(/<link\s+rel="canonical"[^>]*>/, '')
  .replace(/(<meta name="robots" content=")[^"]*"/, '$1noindex"'));

// Pages without SEOHead would otherwise have no share tags once the template's copies are removed.
const withShareTags = (head) => {
  if (head.includes('og:image')) return head;
  const title = head.match(/<title[^>]*>([^<]*)<\/title>/)?.[1] ?? '';
  const description = head.match(/name="description" content="([^"]*)"/)?.[1] ?? '';
  const image = `${SITE_URL}/og-image.png`;
  return `${head}<meta property="og:title" content="${title}"/><meta property="og:description" content="${description}"/><meta property="og:type" content="website"/><meta property="og:image" content="${image}"/><meta name="twitter:card" content="summary_large_image"/><meta name="twitter:image" content="${image}"/>`;
};

const page = (url, { dropRobots = false } = {}) => {
  const rendered = render(url);
  const html = rendered.html;
  const head = withShareTags(rendered.head);
  const base = dropRobots ? stripped.replace(/<meta name="robots"[^>]*>/, '') : stripped;
  return base
    .replace('</head>', () => `${head}</head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${html}</div>`);
};

const titles = new Map();
for (const { path } of PUBLIC_PAGES) {
  const out = page(path);
  const title = out.match(/<title[^>]*>([^<]*)<\/title>/)?.[1];
  if (!title) throw new Error(`${path}: no title`);
  if (titles.has(title)) throw new Error(`${path}: same title as ${titles.get(title)}`);
  titles.set(title, path);
  if (!/<h1[ >]/.test(out)) throw new Error(`${path}: no h1`);
  if (!/name="description"/.test(out)) throw new Error(`${path}: no description`);
  if (!/property="og:image"/.test(out)) throw new Error(`${path}: no share image`);
  write(join('dist', path, 'index.html'), out);
}

write('dist/404.html', page('/this-page-does-not-exist', { dropRobots: true }));

write('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PUBLIC_PAGES.map(({ path }) => `  <url><loc>${SITE_URL}${path}</loc></url>`).join('\n')}
</urlset>
`);

rmSync('dist-ssr', { recursive: true, force: true });
console.log(`pre-rendered ${PUBLIC_PAGES.length} pages`);
process.exit(0); // timers started by the app would otherwise keep node alive
