import type { AllocationDocument } from '../../token/src/allocation.ts';
import { buildPages } from './pages.ts';
import { renderPage } from './render.ts';
import type { RenderOptions } from './render.ts';
import { buildNotFound, buildRobots, buildSitemap } from './extras.ts';

export interface OutputFile {
  /** Path relative to the output directory. */
  readonly file: string;
  readonly html: string;
}

export interface SiteOptions extends RenderOptions {
  /** https URL of an externally hosted waitlist form. Unset means the waitlist is shown as not open. */
  readonly waitlistUrl?: string | undefined;
}

export function buildSite(doc: AllocationDocument, options: SiteOptions = {}): OutputFile[] {
  const pages = buildPages(doc, { waitlistUrl: options.waitlistUrl });
  const html: OutputFile[] = pages.map((page) => ({
    file: page.path === '/' ? 'index.html' : `${page.path.slice(1)}/index.html`,
    html: renderPage(page, options),
  }));
  html.push({
    file: '404.html',
    html: renderPage(buildNotFound(), { ...options, siteUrl: undefined }),
  });
  if (options.siteUrl) {
    html.push({ file: 'sitemap.xml', html: buildSitemap(pages, options.siteUrl) });
  }
  html.push({ file: 'robots.txt', html: buildRobots(options.siteUrl) });
  return html;
}
