'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { TOOLS } from '@/content/tools';
import { SITE } from '@/lib/site';

// Public pages only. Signed-in screens are not listed here, so they get no trail.
const LABELS: Record<string, string> = {
  '/models': 'Models',
  '/templates': 'Templates',
  '/pricing': 'Pricing',
  '/enterprise': 'Enterprise',
  '/developers': 'Developers',
  '/docs': 'Docs',
  '/about': 'About',
  '/contact': 'Contact',
  '/privacy': 'Privacy',
  '/terms': 'Terms',
  '/create': 'Create',
  '/create/image': 'Image',
  '/create/video': 'Video',
  '/create/audio': 'Audio',
  '/create/3d': '3D',
  ...Object.fromEntries(TOOLS.map((tool) => [`/${tool.slug}`, tool.title])),
};

function trailFor(path: string): { name: string; href: string }[] {
  const parts = path.split('/').filter(Boolean);
  const trail = parts.map((part, i) => {
    const href = `/${parts.slice(0, i + 1).join('/')}`;
    // A model page has no label of its own, so its id is shown.
    return { href, name: LABELS[href] ?? (parts[0] === 'models' && i === 1 ? decodeURIComponent(part) : '') };
  });
  return trail.length && trail.every((c) => c.name) ? [{ name: 'Home', href: '/' }, ...trail] : [];
}

export function Breadcrumbs() {
  const trail = trailFor(usePathname());
  if (!trail.length) return null;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${SITE.url}${c.href === '/' ? '' : c.href}` })),
  };
  return (
    <nav aria-label="Breadcrumb" className="mx-auto max-w-site px-5 pt-4 text-xs opacity-70 sm:px-8 lg:px-12">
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
