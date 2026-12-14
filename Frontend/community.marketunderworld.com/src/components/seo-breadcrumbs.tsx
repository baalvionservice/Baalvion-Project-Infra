'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import { usePathname } from 'next/navigation';

// Public pages that have no trail of their own. A path not listed here gets none.
const LABELS: Record<string, string> = {
  '/escrow/intermediaries': 'Intermediaries',
  "/about": "About",
  "/channels": "Channels",
  "/channels/terms": "Marketplace terms",
  "/channels/orders": "My orders",
  "/access": "Access",
  "/contact": "Contact",
  "/dating": "Dating",
  "/education": "Education",
  "/forum": "Forum",
  "/founders": "Founders",
  "/gift-cards": "Gift cards",
  "/grievance": "Grievance redressal",
  "/live-sessions": "Live sessions",
  "/locals": "Locals",
  "/match": "Match",
  "/nightlife/employer": "For employers",
  "/payments": "Payments",
  "/people": "People",
  "/privacy": "Privacy policy",
  "/refund-policy": "Refund policy",
  "/sell": "Sell",
  "/services": "Services",
  "/shipping-policy": "Delivery policy",
  "/shop": "Shop",
  "/terms": "Terms"
};

// Sections whose second part is a name, such as a country.
const SECTIONS: Record<string, string> = { forum: 'Forum', channels: 'Channels' };

// These pages have their own bar under the site header, so they place the trail themselves.
const IN_PAGE = ['/forum', '/shop'];

// Other pages pad their top for the fixed header; the trail sits in that padding and takes no space.
const UNDER_HEADER = { position: 'absolute', top: '5.625rem', left: 0, right: 0, maxWidth: '80rem', margin: '0 auto', padding: '0 1.25rem', zIndex: 20 } as const;
// Gift cards has a floating bar of its own at the usual height.
const LOWER: Record<string, string> = { '/gift-cards': '12.5rem' };

export function SeoBreadcrumbs({ inPage = false }: { inPage?: boolean }) {
  const path = usePathname() ?? '';
  const parts = path.split('/').filter(Boolean);
  const section = parts.length === 2 ? SECTIONS[parts[0]] : undefined;
  const title = (slug: string) => slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const name = LABELS[path] ?? (section ? title(parts[1]) : '');
  if (!name || inPage !== IN_PAGE.includes(section ? `/${parts[0]}` : path)) return null;

  const trail = [
    { name: 'Home', href: '/' },
    ...(section && !LABELS[path] ? [{ name: section, href: `/${parts[0]}` }] : []),
    { name, href: path },
  ];

  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((step, i) => ({ '@type': 'ListItem', position: i + 1, name: step.name, item: `https://community.marketunderworld.com${step.href === '/' ? '' : step.href}` })),
  };

  const json = (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
  );
  // Forum board pages show their own trail on screen, so they only need the data.
  if (section && parts[1] !== 'join') return json;

  return (
    <nav aria-label="Breadcrumb" style={{ ...(inPage ? { padding: parts[0] === 'forum' ? '0.5rem 1.25rem' : 0 } : { ...UNDER_HEADER, top: LOWER[path] ?? UNDER_HEADER.top }), fontSize: '0.75rem', lineHeight: '1rem', opacity: 0.7 }}>
      {json}
      <ol style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', listStyle: 'none', margin: 0, padding: 0 }}>
        {trail.slice(0, -1).map((step) => (
          <Fragment key={step.href}>
            <li>
              <Link href={step.href}>{step.name}</Link>
            </li>
            <li aria-hidden="true">/</li>
          </Fragment>
        ))}
        <li aria-current="page">{name}</li>
      </ol>
    </nav>
  );
}
