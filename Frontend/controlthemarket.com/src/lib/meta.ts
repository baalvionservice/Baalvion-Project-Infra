import type { Metadata } from 'next';
import { SITE } from './site';

export const meta = (title: string, description: string, path: string): Metadata => ({
  title,
  description,
  alternates: { canonical: path },
  openGraph: { title: `${title} | ${SITE.name}`, description, url: path, siteName: SITE.name, type: 'website', images: ['/opengraph-image'] },
});
