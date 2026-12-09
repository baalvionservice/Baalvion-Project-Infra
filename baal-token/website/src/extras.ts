import { esc } from './render.ts';
import type { Page } from './render.ts';

export function buildNotFound(): Page {
  return {
    path: '/404',
    title: 'Page not found',
    description: 'This page does not exist.',
    body: `<h1>Page not found</h1>
<p>The page you asked for does not exist. Start from the <a href="/">home page</a> or the <a href="/launch-status">launch status</a>.</p>`,
  };
}

export function buildSitemap(pages: readonly Page[], siteUrl: string): string {
  const urls = pages
    .map((p) => `  <url><loc>${esc(siteUrl + (p.path === '/' ? '/' : `${p.path}/`))}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

export function buildRobots(siteUrl?: string): string {
  return `User-agent: *\nAllow: /\n${siteUrl ? `Sitemap: ${siteUrl}/sitemap.xml\n` : ''}`;
}
