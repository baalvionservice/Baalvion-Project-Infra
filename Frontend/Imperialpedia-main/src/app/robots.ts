import { MetadataRoute } from 'next';
import { env } from '@/config/env';
import { directoryConfig } from '@/config/directory';

/**
 * robots.txt configuration for search engine crawlers.
 * Engineered to maximize discovery of intelligence nodes while shielding governance clusters.
 */

const ALLOW = [
  '/',
  '/about',
  '/contact',
  '/privacy-policy',
  '/terms-of-service',
  '/disclaimer',
  '/transparency',
  '/budgeting',
  '/financial-intelligence',
  '/financial-intelligence/',
  '/authors',
  '/authors/',
  '/financial-tools/',
  // The business directory. Explicitly allowed rather than left to the '/' rule so a future
  // edit to DISALLOW cannot accidentally take the whole directory out of the crawl — and so
  // it is obvious to a reader that these pages are meant to be crawled.
  '/directory',
  '/directory/',
];

const DISALLOW = [
  '/admin/',
  '/api/',
  '/private/',
  '/creator/dashboard/',
  '/dashboard/',
  '/editor/',
  '/writer/',
  '/outline',
  '/auth/',
  '/maintenance',
  // Placeholder/skeleton pages with no real content yet — keep out of crawl
  // and index until real pricing tiers / dataset listings ship.
  '/pricing',
  '/datasets',
  // Directory SEARCH results only. The result space is unbounded (any query x any filter x
  // any page), every page of it duplicates listing pages that already exist, and none of it
  // has ever been indexed — so blocking the crawl outright costs nothing and saves real crawl
  // budget. This is safe here precisely BECAUSE the path is new: the trap documented below
  // (blocking a URL Google already has indexed freezes it in the index) does not apply.
  //
  // Note the deliberate asymmetry with the rest of the directory: browsable listing and
  // profile pages are NOT blocked here. Their indexing is controlled by meta robots from the
  // server's indexability decision, which is the right tool — robots.txt would stop Google
  // seeing the noindex at all.
  '/directory/search',
  // Authenticated ownership surfaces. Per-user pages with nothing to index, and a crawler
  // spending budget on claim forms is spending it on nothing. Safe to block outright: these
  // paths are new and have never been indexed, so the freeze-in-the-index trap noted below
  // does not apply. The pages also carry their own noindex.
  '/directory/claim',
  '/directory/manage',
  // NOTE: /calculators/, /terms (+/terms-beginning-with-), /topics, and
  // /learning-paths are deliberately NOT disallowed here even though they're
  // dead (404/410) — every one of them was previously indexed, and blocking a
  // URL Google already has indexed stops it from ever re-crawling to see the
  // 404/410, which freezes it in the index instead of removing it (confirmed
  // via GSC's "Blocked by robots.txt" bucket sitting on old /terms/* URLs).
  // Once GSC shows them fully deindexed, re-disallowing is optional — there's
  // no live content behind these paths to protect either way.
];

// AI crawlers explicitly allowed (same allow/disallow scope as regular search
// engines — private routes stay protected from AI bots too). Covers both
// training crawlers (GPTBot, CCBot, Bytespider, Google-Extended, Amazonbot)
// and live citation/search bots (OAI-SearchBot, ChatGPT-User, PerplexityBot,
// ClaudeBot, Applebot-Extended) so content can surface — and be cited — in
// AI answer engines (ChatGPT, Perplexity, Google AI Overviews, Copilot).
const AI_USER_AGENTS = [
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
  'Bytespider',
  'Amazonbot',
  'Diffbot',
  'meta-externalagent',
];

export default function robots(): MetadataRoute.Robots {
  const baseUrl = env.siteUrl || 'https://imperialpedia.com';

  return {
    rules: [
      // Google's AdSense ad-serving crawler needs full access to read page
      // content and choose relevant/safe ads, even on routes hidden from
      // search engines below -- with no dedicated rule it falls back to the
      // '*' group's DISALLOW list, which is Google's documented cause of
      // "couldn't verify your site" / ads not serving.
      { userAgent: 'Mediapartners-Google', allow: '/' },
      { userAgent: '*', allow: ALLOW, disallow: DISALLOW },
      ...AI_USER_AGENTS.map((userAgent) => ({ userAgent, allow: ALLOW, disallow: DISALLOW })),
    ],
    // The directory keeps its own sitemap index (a sharded set built from the backend's
    // indexability decision) and is declared alongside the article sitemaps rather than
    // merged into them — the two systems have separate scales, lifecycles and origins.
    sitemap: [
      `${baseUrl}/sitemap.xml`,
      `${baseUrl}/news-sitemap.xml`,
      `${directoryConfig.siteUrl}${directoryConfig.basePath}/sitemap.xml`,
    ],
  };
}
