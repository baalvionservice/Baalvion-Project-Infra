'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { absoluteUrl } from '@/lib/site-url';

// Public pages only. A path with no label here gets no trail.
const LABELS: Record<string, string> = {
  '/about': 'About',
  '/badges': 'Badges',
  '/blog': 'Blog',
  '/companies': 'Companies',
  '/contact': 'Contact',
  '/data-deletion': 'Data deletion',
  '/grievance': 'Grievance redressal',
  '/leaderboard': 'Leaderboard',
  '/payment-policy': 'Payment policy',
  '/pricing': 'Pricing',
  '/privacy': 'Privacy policy',
  '/refund-policy': 'Refund policy',
  '/shipping-policy': 'Service delivery policy',
  '/terms': 'Terms of service',
};

export function Breadcrumbs() {
  const pathname = usePathname() ?? '';
  const parts = pathname.split('/').filter(Boolean);
  // A blog article uses its address as the label.
  const article = parts[0] === 'blog' && parts.length === 2 ? parts[1].split('-').join(' ') : '';
  if (!LABELS[pathname] && !article) return null;

  const trail = [{ href: '/', name: 'Home' }];
  if (article) {
    trail.push({ href: '/blog', name: 'Blog' });
    trail.push({ href: pathname, name: article.charAt(0).toUpperCase() + article.slice(1) });
  } else {
    trail.push({ href: pathname, name: LABELS[pathname] });
  }
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: absoluteUrl(c.href) })),
  };

  return (
    <nav aria-label="Breadcrumb" className="mx-auto w-full max-w-7xl px-4 pt-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
      <ol className="flex flex-wrap gap-2">
        {trail.map((c, i) => (
          <li key={c.href} className="flex gap-2">
            {i > 0 && <span aria-hidden="true">/</span>}
            {i === trail.length - 1 ? <span aria-current="page">{c.name}</span> : <Link href={c.href} className="hover:underline">{c.name}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
