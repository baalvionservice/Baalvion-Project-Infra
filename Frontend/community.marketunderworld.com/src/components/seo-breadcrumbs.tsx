'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import { usePathname } from 'next/navigation';
import { PAGE_ROUTES } from '@/lib/page-routes';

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

// Links in a trail are small; this widens the touch area to about 40px without moving anything.
const TAP = { display: 'inline-block', padding: '0.625rem 0.25rem', margin: '-0.625rem -0.25rem' } as const;

// Every other page gets a trail built from its address. Areas that already draw their own trail, and screens that
// should stay clean (home, sign-in, the admin area, blocked-access pages, public profiles), are left alone.
const OWN_TRAIL = ['/admin', '/auth', '/forum', '/shop', '/clubs', '/calendar', '/marketplace', '/access-blocked', '/access-code', '/onboarding', '/p', '/u', '/student/dashboard', '/teacher-dashboard', '/student-dashboard', '/api'];
const WORDS: Record<string, string> = { kyc: 'Identity check', faq: 'FAQ', dj: 'DJ', vip: 'VIP', ai: 'AI', ids: 'IDs' };
const sentence = (slug: string) => {
  const t = slug.split('-').map((w) => WORDS[w] ?? w).join(' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const isId = (seg: string) => /^\d+$/.test(seg) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(seg) || /^[0-9a-f]{16,}$/i.test(seg);

function GenericTrail({ parts, flow = false }: { parts: string[]; flow?: boolean }) {
  const steps = parts.map((seg, i) => {
    const href = '/' + parts.slice(0, i + 1).join('/');
    // A middle step links only if it is a real page; the last one is where you are.
    return { name: isId(seg) ? 'Details' : sentence(seg), href: i < parts.length - 1 && PAGE_ROUTES.has(href) ? href : null };
  });
  return (
    <nav aria-label="Breadcrumb" style={{ ...(flow ? { padding: '0 0 0.75rem' } : UNDER_HEADER), fontSize: '0.75rem', lineHeight: '1rem', opacity: 0.7 }}>
      <ol style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', listStyle: 'none', margin: 0, padding: 0 }}>
        <li><Link href="/" style={TAP}>Home</Link></li>
        {steps.map((step, i) => (
          <Fragment key={i}>
            <li aria-hidden="true">/</li>
            <li aria-current={i === steps.length - 1 ? 'page' : undefined}>{step.href ? <Link href={step.href} style={TAP}>{step.name}</Link> : step.name}</li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}

// Sections whose pages all carry an id in the address are not in the route list, so they are named here.
const SECTION_ROOTS = new Set(['invoice', 'p', 'u', 'student', 'admin', ...[...PAGE_ROUTES].map((route) => route.split('/')[1])]);

// flow: the page has its own side menu and header, so the trail sits in the page's own flow instead of under the site header.
export function SeoBreadcrumbs({ inPage = false, flow = false }: { inPage?: boolean; flow?: boolean }) {
  const path = usePathname() ?? '';
  const parts = path.split('/').filter(Boolean);
  const section = parts.length === 2 ? SECTIONS[parts[0]] : undefined;
  // An address outside every section of the site is a "not found" page. The server renders that page under
  // another address, so a trail built from the address would not match in the browser.
  if (parts.length > 0 && !SECTION_ROOTS.has(parts[0])) return null;
  const title = (slug: string) => slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  if (flow) return <GenericTrail parts={parts} flow />;
  const name = LABELS[path] ?? (section ? title(parts[1]) : '');
  if (!name && !inPage && parts.length > 0 && !OWN_TRAIL.some((p) => path === p || path.startsWith(p + '/'))) return <GenericTrail parts={parts} />;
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
              <Link href={step.href} style={TAP}>{step.name}</Link>
            </li>
            <li aria-hidden="true">/</li>
          </Fragment>
        ))}
        <li aria-current="page">{name}</li>
      </ol>
    </nav>
  );
}
