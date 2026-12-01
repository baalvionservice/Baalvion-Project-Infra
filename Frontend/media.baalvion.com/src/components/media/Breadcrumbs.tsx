import Link from 'next/link';
import { SITE_URL } from '@/lib/seo';
import { JsonLd } from './JsonLd';

export type Crumb = [name: string, path: string];

/** The trail below Home. The last entry is the current page. */
export function Breadcrumbs({ trail }: { trail: Crumb[] }) {
  const crumbs: Crumb[] = [['Home', '/'], ...trail];
  return (
    <>
      <nav aria-label="Breadcrumb" className="container mx-auto px-4 pt-5 text-sm text-zinc-400 md:px-6">
        <ol className="flex flex-wrap gap-2">
          {crumbs.map(([name, path], index) => (
            <li key={path} className="flex gap-2">
              {index > 0 && <span aria-hidden="true">/</span>}
              {index === crumbs.length - 1 ? (
                <span aria-current="page" className="text-zinc-200">{name}</span>
              ) : (
                <Link href={path} className="hover:text-white">{name}</Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: crumbs.map(([name, path], index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name,
            item: `${SITE_URL}${path === '/' ? '' : path}`,
          })),
        }}
      />
    </>
  );
}
