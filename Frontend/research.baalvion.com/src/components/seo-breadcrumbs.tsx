'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

// Public pages that have no trail of their own. A path not listed here gets none.
const LABELS: Record<string, string> = {
  "/about": "About",
  "/contact": "Contact",
  "/faq": "FAQ",
  "/grievance": "Grievance redressal",
  "/help": "Help",
  "/methodology": "Methodology",
  "/outliers": "Outliers",
  "/pricing": "Pricing",
  "/privacy": "Privacy policy",
  "/refund-policy": "Refund policy",
  "/shipping-policy": "Delivery policy",
  "/terms": "Terms"
};

// Sections whose second part is a name, such as a country.
const SECTIONS: Record<string, string> = {"trending":"Trending"};

export function SeoBreadcrumbs() {
  const path = usePathname() ?? '';
  const parts = path.split('/').filter(Boolean);
  const section = parts.length === 2 ? SECTIONS[parts[0]] : undefined;
  const title = (slug: string) => slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const name = LABELS[path] ?? (section ? `${section}: ${title(parts[1])}` : '');
  if (!name) return null;

  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://research.baalvion.com' },
      { '@type': 'ListItem', position: 2, name, item: `https://research.baalvion.com${path}` },
    ],
  };

  return (
    <nav aria-label="Breadcrumb" className="seo-bc" style={{ width: '100%', maxWidth: '80rem', margin: '0 auto', padding: '0.75rem 1.25rem 0', fontSize: '0.75rem', opacity: 0.7 }}>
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
