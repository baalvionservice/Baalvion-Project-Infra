import { getSitemapPage } from '@/lib/directory/api';
import { directoryConfig, directoryUrl } from '@/config/directory';

/**
 * One page of a typed child sitemap, e.g. /directory/sitemaps/businesses/3.xml
 *
 * Only URLs the indexability rules marked indexable ever reach here — the backend applies the
 * same service the page renderer uses, so a URL can never be noindex on the page yet present
 * in the sitemap.
 */

export const revalidate = 3600;

const ALLOWED_TYPES = new Set(['countries', 'regions', 'cities', 'categories', 'businesses']);

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ type: string; page: string }> },
) {
  const { type, page: rawPage } = await params;

  // Reject unknown types outright rather than proxying arbitrary strings to the API.
  if (!ALLOWED_TYPES.has(type)) {
    return new Response('Not found', { status: 404 });
  }

  // Filenames arrive as "3.xml"; tolerate a bare "3" too.
  const pageNumber = Number.parseInt(rawPage.replace(/\.xml$/, ''), 10);
  if (!Number.isFinite(pageNumber) || pageNumber < 1) {
    return new Response('Not found', { status: 404 });
  }

  const data = await getSitemapPage(type, pageNumber).catch(() => null);
  if (!data) return new Response('Not found', { status: 404 });

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${data.urls
  .map((entry) => {
    // The backend sends the canonical absolute URL alongside the segments. Preferring it
    // guarantees the sitemap and the page's own canonical tag are the same string, rather
    // than two independent reconstructions that can drift apart.
    const loc = escapeXml(entry.url || directoryUrl(...entry.path));
    const lastmod = entry.lastmod ? `<lastmod>${new Date(entry.lastmod).toISOString()}</lastmod>` : '';
    return `  <url><loc>${loc}</loc>${lastmod}</url>`;
  })
  .join('\n')}
</urlset>`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': `public, max-age=${directoryConfig.revalidate.listing}, s-maxage=3600`,
    },
  });
}
