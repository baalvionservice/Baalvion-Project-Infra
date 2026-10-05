import type { ApprovedDoc } from './approved-legal.ts';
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
  /** Lawyer-approved legal pages (see website/legal/approved). */
  readonly approved?: readonly ApprovedDoc[] | undefined;
}

export function buildSite(doc: AllocationDocument, options: SiteOptions = {}): OutputFile[] {
  const legalLinks = (options.approved ?? []).map((d) => [d.path, d.label] as const);
  const renderOptions = { ...options, legalLinks };
  const pages = buildPages(doc, { waitlistUrl: options.waitlistUrl, approved: options.approved });
  const html: OutputFile[] = pages.map((page) => ({
    file: page.path === '/' ? 'index.html' : `${page.path.slice(1)}/index.html`,
    html: renderPage(page, renderOptions),
  }));
  html.push({
    file: '404.html',
    html: renderPage(buildNotFound(), { ...renderOptions, siteUrl: undefined }),
  });
  if (options.siteUrl) {
    html.push({ file: 'sitemap.xml', html: buildSitemap(pages, options.siteUrl) });
  }
  html.push({ file: 'robots.txt', html: buildRobots(options.siteUrl) });
  return html;
}
