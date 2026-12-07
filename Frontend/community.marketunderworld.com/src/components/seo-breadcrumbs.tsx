'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

// Public pages that have no trail of their own. A path not listed here gets none.
const LABELS: Record<string, string> = {
  "/about": "About",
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
  "/services": "Services",
  "/shipping-policy": "Delivery policy",
  "/shop": "Shop",
  "/terms": "Terms"
};

// Sections whose second part is a name, such as a country.
const SECTIONS: Record<string, string> = {};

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
  const name = LABELS[path] ?? (section ? `${section}: ${title(parts[1])}` : '');
  if (!name || inPage !== IN_PAGE.includes(path)) return null;

  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://community.marketunderworld.com' },
      { '@type': 'ListItem', position: 2, name, item: `https://community.marketunderworld.com${path}` },
    ],
  };

  return (
    <nav aria-label="Breadcrumb" style={{ ...(inPage ? { padding: path === '/forum' ? '0.5rem 1.25rem' : 0 } : { ...UNDER_HEADER, top: LOWER[path] ?? UNDER_HEADER.top }), fontSize: '0.75rem', lineHeight: '1rem', opacity: 0.7 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
      <ol style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', listStyle: 'none', margin: 0, padding: 0 }}>
        <li>
          <Link href="/">Home</Link>
        </li>
        <li aria-hidden="true">/</li>
        <li aria-current="page">{name}</li>
      </ol>
    </nav>
  );
}
