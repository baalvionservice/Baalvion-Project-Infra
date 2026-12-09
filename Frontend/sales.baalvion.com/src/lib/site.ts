import { PRODUCT } from './text';

/** The public address of the site, with no trailing slash. */
export const SITE_URL = (process.env.SITE_URL ?? 'https://sales.baalvion.com').replace(/\/+$/, '');

// The registered name and operating address, as in @baalvion/company, which is the one source for them.
export const LEGAL_NAME = 'Baalvion Industries Private Limited';
export const OPERATING_ADDRESS = 'Yeshwant Avenue Building, NX Road, Y K Nagar, Virar West, Virar, Maharashtra 401303, India';

export const DESCRIPTION = 'An AI phone assistant for clinics, hospitals and property developers. It answers calls, books visits, takes messages and reports every result.';

export const SOCIAL_IMAGE = '/opengraph-image';

export const absolute = (path: string) => `${SITE_URL}${path}`;

/** Shown to search engines. It states only what the company is and what the product does. */
export const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: PRODUCT,
  legalName: LEGAL_NAME,
  url: SITE_URL,
  parentOrganization: { '@type': 'Organization', name: LEGAL_NAME },
};

export const websiteJsonLd = { '@context': 'https://schema.org', '@type': 'WebSite', name: PRODUCT, url: SITE_URL };

export const breadcrumbJsonLd = (trail: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: absolute(t.path) })),
});
