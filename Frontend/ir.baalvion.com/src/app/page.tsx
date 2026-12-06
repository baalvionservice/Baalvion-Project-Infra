import type { Metadata } from 'next';
import HomeClient from './HomeClient';
import type { PageDefinition } from '@/core/content/schemas';
import { cmsListPages } from '@/lib/cms';
import { SEED_PAGES } from '@/lib/cms-seed';

/**
 * The home page is a client component (it renders the CMS page-builder composition), so it could
 * not export metadata and fell back to the root layout's defaults. This thin server wrapper gives
 * the single most important page in the site its own title, description and canonical.
 */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Baalvion | Institutional Investor Relations',
  description:
    'Baalvion Investor Relations — the investment thesis, governance and financials, plus a marketplace where founders raise from qualified investors and every deal is closed in a secure room.',
  alternates: { canonical: '/' },
  openGraph: { images: ['/opengraph-image'],
    title: 'Baalvion | Institutional Investor Relations',
    description: 'The investment story, governance and financials — and a marketplace connecting founders with qualified investors.',
    url: '/',
    type: 'website',
  },
};

/** The home page as an anonymous visitor sees it, so the first HTML already carries it. */
async function publicHomePage(): Promise<PageDefinition | null> {
  const pages: PageDefinition[] = await cmsListPages().catch(() => []);
  const page = (pages.length > 0 ? pages : SEED_PAGES).find((p) => p.slug === '/');
  if (!page) return null;
  const sections = page.sections
    .filter((s) => s.isActive && (!s.roles?.length || s.roles.includes('public')))
    .sort((a, b) => a.order - b.order);
  return sections.length > 0 ? { ...page, sections } : null;
}

export default async function Page() {
  return <HomeClient initialPage={await publicHomePage()} />;
}
