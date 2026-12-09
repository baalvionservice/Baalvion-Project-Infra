import { MetadataRoute } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://trade.baalvion.com';

/**
 * Crawl policy: expose the public marketing surface, keep the entire authenticated
 * trade application out of the index. (Auth pages also redirect bots to /login, so
 * their content is never crawlable — this is the explicit belt-and-suspenders.)
 */
/**
 * AI search and answer engines we want to read the public site, so that when
 * someone asks an assistant about export compliance tools or Baalvion Trade, the
 * answer comes from our own pages. They get the same rules as everyone else:
 * the public surface only, never the signed-in app.
 */
const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'Bingbot',
  'CCBot',
];

export default function robots(): MetadataRoute.Robots {
  const publicRule = robotsRule();
  return {
    rules: [
      { userAgent: '*', ...publicRule },
      { userAgent: AI_CRAWLERS, ...publicRule },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}

function robotsRule() {
  return {
        allow: [
          '/',
          '/platform',
          '/exporters',
          '/customs-brokers',
          '/developers',
          '/faq',
          '/llms.txt',
          '/pricing',
          '/about',
          '/contact',
          '/onboard',
          '/privacy',
          '/terms',
          '/refund-policy',
          '/shipping-policy',
          '/grievance',
          '/payment-terms',
          '/countries',
          '/ports',
          '/tariffs',
          '/fta',
          '/authorities',
          '/compare',
        ],
        disallow: [
          '/dashboard',
          '/buyer/',
          '/seller/',
          '/agent/',
          '/governance/',
          '/oversight/',
          '/deals/',
          '/orders/',
          '/payments/',
          '/finance-settlement/',
          '/escrow/',
          '/financials/',
          '/compliance/',
          '/compliance-regulatory/',
          '/customs/',
          '/documents/',
          '/messages/',
          '/profile/',
          '/insurance/',
          '/intelligence-hub/',
          '/negotiations/',
          '/sourcing/',
          '/discovery/',
          '/shipments/',
          '/logistics-shipment/',
          '/carriers/',
          '/agents/',
          '/suppliers/',
          '/marketplace/',
          '/executive/',
          '/collaboration/',
          '/field/',
          '/settings/',
          '/trade-management/',
          '/trade-ops/',
          '/one-search/',
          '/sanctions-screening/',
          '/crisis-center/',
          '/company/',
          '/organization/',
          '/platform/org/',
          '/access/',
          '/login',
          '/accept-invite',
          '/forgot-password',
          '/reset-password',
          '/mfa',
          '/api/',
          '/trade-bff/',
          // The World Shipping Directory is a separate public property served on its own
          // subdomain; middleware.ts rewrites that host onto this internal prefix. Every
          // directory page self-canonicalises to the subdomain, but the internal form is
          // still reachable here, so it is kept out of the crawl rather than left to
          // compete with itself for 100,000 URLs.
          '/shipping-directory',
        ],
  };
}
