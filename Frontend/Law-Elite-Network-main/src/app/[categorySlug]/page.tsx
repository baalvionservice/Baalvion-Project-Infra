import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { notFound } from 'next/navigation';
import { fetchPublicApi } from '@/lib/api/public-fetch';
import { cmsGetArticles } from '@/lib/cms';
import { PublicFooter } from '@/components/knowledge/PublicFooter';
import { getArticlesByCategorySlug } from '@/data/law-content';
import { ROOT_FLAT_ARTICLE_SLUGS } from '@/lib/article-url';
import { fetchArticleForRender } from '@/lib/article-fetch';
import { unwrapRetiredLinks } from '@/lib/content/retired-links';
import { ArticleView } from '@/components/knowledge/ArticleView';
import { ArticleJsonLd } from '@/lib/seo/article-seo';
import seedData from '../../../docs/seed-data.json';
import { CMS_ONLY_CATEGORIES } from '@/lib/cms-only-categories';
import { CategoryContent } from './CategoryContent';
import { CURRENT_CATEGORY_SLUGS } from '@/lib/category-slugs';
import { AdSlot } from '@/components/ads/AdSlot';
import { KeyLegalTerms } from '@/components/knowledge/KeyLegalTerms';
import { CategoryExpertiseByline } from './CategoryExpertiseByline';
import { extractFaqSection } from '@/lib/seo/faq-section-extractor';
import { FrequentlyAskedQuestions } from '@/components/knowledge/FrequentlyAskedQuestions';
import { LawSchoolStartHere, LawSchoolTopicClusters, StudyHourPlanner } from './LawSchoolSuccessExtras';
import { getKeyLegalTermsForCategory } from '@/lib/category-key-terms';
import { StoryCard } from '@/components/knowledge/news/StoryCard';
import { LatestRail } from '@/components/knowledge/news/LatestRail';
import { Breadcrumbs } from '@/components/knowledge/Breadcrumbs';
import { EntertainmentTypeHub } from '@/components/entertainment/EntertainmentTypeHub';
import { getMergedEntertainmentEntities } from '@/lib/entertainment-server';
import type { EntertainmentTypeSlug } from '@/types/entertainment';

// This is where /movies, /television, /streaming, /music actually live (they
// are entertainment-pillar entries in CMS_ONLY_CATEGORIES, not separate
// routes) -- mapping a category slug to the EntertainmentEntity `type`(s) it
// covers lets this one page show "browse the movies/shows/albums themselves"
// above the usual article list, satisfying the directory-page ask without a
// second, competing route at the same URL. /celebrity-news intentionally has
// no mapping -- it's news coverage, not a catalog of entities.
const ENTERTAINMENT_ENTITY_TYPE_MAP: Record<string, EntertainmentTypeSlug[]> = {
  movies: ['movie'],
  television: ['tv-show'],
  streaming: ['streaming-show'],
  music: ['music-release', 'album', 'song'],
};

const SITE = process.env.NEXT_PUBLIC_APP_URL || 'https://lawelitenetwork.com';
// Same AdSense slot as AD_PLACEMENTS.CATEGORY_HERO (AdManager.tsx) -- literal
// because that file is 'use client' and its export doesn't survive an import
// into this server component (resolved to a client-ref stub with no keys).
const CATEGORY_AD_SLOT_ID = '4123514154';

// Serve a cached page and refresh it in the background every 5 minutes,
// instead of re-rendering (and re-fetching from the CMS/law-service) on
// every single visitor/Googlebot request.
// Raised off the 5-minute clock: /api/revalidate's revalidateTag() refreshes
// this on publish, so the window is only the no-webhook safety net.
export const revalidate = 86400;

// `revalidate` above only produces a cached HTML response for paths Next
// knows about ahead of time -- without this, a dynamic segment with no
// generateStaticParams renders fully per-request regardless of `revalidate`.
// The 8 practice-area hubs are a small, known, local list, so prerendering
// them here is what actually makes this route ISR'd instead of always-live.
export function generateStaticParams() {
  return CURRENT_CATEGORY_SLUGS.map((categorySlug) => ({ categorySlug }));
}

function bundledCategory(slug: string) {
  if (CMS_ONLY_CATEGORIES[slug]) return CMS_ONLY_CATEGORIES[slug];
  const cat = (seedData as any).categories?.find((c: any) => c.slug === slug);
  if (cat) {
    return {
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      descriptionHtml: cat.descriptionHtml,
      pillarTitle: cat.pillarTitle,
    };
  }
  const first = getArticlesByCategorySlug(slug)[0];
  return first ? { ...first.category, description: '' } : null;
}

/**
 * Server-side so the masthead H1 + description are present in the first
 * response — the previous client-only version fetched the category in
 * useEffect, so crawlers only ever saw a loading spinner (no <h1> at all).
 *
 * Local (bundled/CMS-only) fields always merge under the live result rather
 * than being discarded on a live hit: law-service's /categories response has
 * no concept of `descriptionHtml`/`pillarTitle` (the written hub-overview
 * content), so a live category with the same slug would otherwise silently
 * blank out editorial copy that only exists locally -- e.g. tech-ip's.
 */
async function fetchCategory(slug: string): Promise<any | null> {
  // AdSense-readiness retirement (see category-slugs.ts's CURRENT_CATEGORY_SLUGS
  // comment): bundledCategory() below still has real, non-fabricated entries
  // for all 11 retired categories (seed-data.json + cms-only-categories.ts
  // were left untouched -- retiring a category means unlisting it, not
  // deleting its data). The next.config.ts redirects() list is what actually
  // keeps a retired category's URL from reaching this function today, but
  // this route must not depend solely on that external list staying in sync
  // -- fail closed here too, before even computing `local`, so a
  // slug that isn't (or is no longer) one of the 5 live categories can never
  // render a full category page through this fallback regardless of what
  // next.config.ts does or doesn't redirect.
  if (!(CURRENT_CATEGORY_SLUGS as readonly string[]).includes(slug)) return null;
  const local = bundledCategory(slug);
  const j = await fetchPublicApi(`/categories/${encodeURIComponent(slug)}`);
  const live = j?.data;
  if (!live) return local;
  return local ? { ...local, ...live } : live;
}

export default async function CategoryPage(
  { params }: { params: Promise<{ categorySlug: string }> },
) {
  const { categorySlug } = await params;
  const category = await fetchCategory(categorySlug);

  // A handful of standalone guides (see ROOT_FLAT_ARTICLE_SLUGS) are published
  // at a bare root URL instead of the usual /{category}/{slug} shape, so this
  // catch-all segment doubles as their article route -- checked only for the
  // explicit allowlist so an ordinary unknown/mistyped category still 404s
  // without an extra CMS round-trip.
  if (!category && ROOT_FLAT_ARTICLE_SLUGS.has(categorySlug)) {
    const article = await fetchArticleForRender(categorySlug);
    if (article) {
      return (
        <>
          <ArticleJsonLd article={article} slug={categorySlug} site={SITE} />
          <ArticleView article={article} slug={categorySlug} />
        </>
      );
    }
  }

  // Real 404 (not a themed component with an implicit 200) -- this segment is
  // now a top-level catch-all for any unmatched single path segment site-wide,
  // not just paths that already start with /law/, so it must fail closed.
  // src/app/[categorySlug]/not-found.tsx renders the themed empty state.
  if (!category) notFound();

  // CMS-authored articles (admin panel, incl. any uploaded featured image) for this
  // category. CategoryContent previously only queried law-service (empty in production),
  // so these — and their images — never appeared on the practice-area page even though
  // the article detail page rendered them correctly. Fetched here (server) because
  // cms.ts's env vars are server-only, then handed down as a prop.
  const cmsArticles = await cmsGetArticles(undefined, categorySlug).catch(() => []);

  const entityTypes = ENTERTAINMENT_ENTITY_TYPE_MAP[categorySlug];
  const entities = entityTypes
    ? (await getMergedEntertainmentEntities()).filter((e) => entityTypes.includes(e.type))
    : [];

  // Investopedia-style "spotlight" split for this practice area: one lead
  // story with a full photo on the left, a thumbnail-led rail of the next
  // few most-viewed guides on the right -- same lead+rail pattern the
  // homepage already uses (StoryCard variant="lead" + LatestRail), reused
  // here rather than re-derived so the two pages share one visual language.
  // CMS wins on a slug collision (admin-authored, incl. any uploaded photo),
  // bundled fills the rest; sorted by views like CategoryContent's own feed.
  const bundledForSpotlight = getArticlesByCategorySlug(categorySlug);
  const spotlightSeen = new Set<string>();
  const spotlightPool = [...cmsArticles, ...bundledForSpotlight]
    .filter((a: any) => {
      if (!a?.slug || spotlightSeen.has(a.slug)) return false;
      spotlightSeen.add(a.slug);
      return true;
    })
    // CMS articles carry `excerpt`, not `summary` -- StoryCard/LatestRail
    // read `summary`, so without this a CMS-led spotlight silently loses
    // its dek paragraph even though the CMS record has one.
    .map((a: any) => ({ ...a, summary: a.summary ?? a.excerpt }))
    .sort((a: any, b: any) => (b.views || 0) - (a.views || 0));

  const spotlightLead = spotlightPool[0];
  const spotlightSecondary = spotlightPool.slice(1, 5);
  const spotlightExcludeSlugs = [spotlightLead, ...spotlightSecondary]
    .filter(Boolean)
    .map((a: any) => a.slug);

  // Only the legal pillar's hubs are framed as a lawyer/practice-area
  // resource -- an Entertainment hub (Movies, Music, ...) using the same
  // "{name} Lawyers" wording would be nonsensical (see cms-only-categories.ts's
  // `pillar` field).
  const isEntertainment = category.pillar === 'entertainment';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: isEntertainment ? category.name : `${category.name} Lawyers`,
    description: category.description || (isEntertainment
      ? `${category.name} coverage on Law Elite Network.`
      : `Verified ${category.name} lawyers and legal resources.`),
    url: `${SITE}/${categorySlug}`,
    isPartOf: { '@type': 'WebSite', name: 'Law Elite Network', url: SITE },
  };
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE },
      { '@type': 'ListItem', position: 2, name: category.name, item: `${SITE}/${categorySlug}` },
    ],
  };

  // Only ever reads an editor-authored "Frequently Asked Questions" section
  // out of descriptionHtml -- same extractor an article's body uses, see
  // key-takeaways-extractor.ts's doc comment for why this never generates
  // pairs from the surrounding prose.
  const { pairs: faqPairs, html: descriptionHtmlWithoutFaq } = category.descriptionHtml
    ? extractFaqSection(category.descriptionHtml)
    : { pairs: [], html: '' };
  const faqLd = faqPairs.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqPairs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      }
    : null;

  // Splits off the hub's opening `<p>` so Key Terms can sit right under the
  // intro, ahead of the rest of the prose, instead of ending up wherever the
  // prose happens to end (which is right before the article grid on a
  // longer hub -- exactly the "reading flow interrupted by reference
  // content" problem the bottom-of-page appendix section is fixing for the
  // author bio and external sources).
  const firstParagraphEnd = descriptionHtmlWithoutFaq.indexOf('</p>');
  const introHtml = firstParagraphEnd === -1 ? descriptionHtmlWithoutFaq : descriptionHtmlWithoutFaq.slice(0, firstParagraphEnd + 4);
  const restOfDescriptionHtml = firstParagraphEnd === -1 ? '' : descriptionHtmlWithoutFaq.slice(firstParagraphEnd + 4);

  return (
    <div className="min-h-screen bg-white pt-[60px] lg:pt-[96px]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}
      <main className="pb-24">
        {/* Category masthead */}
        <section className="border-b-4 border-[#E13131] bg-slate-900 text-white shadow-md">
          <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-12 md:py-16">
            <Link
              href="/"
              className="flex w-fit items-center gap-2 text-[11px] font-black uppercase tracking-widest text-[#E13131] hover:text-white transition-colors group mb-4 bg-slate-800 px-3 py-1 rounded-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" /> All Topics
            </Link>
            <Breadcrumbs
              category={{ name: category.name, slug: categorySlug }}
              categoryIsCurrentPage
              hideBackLink
            />
            <span className="inline-block bg-[#E13131] text-white text-[10px] font-black uppercase tracking-[0.2em] px-2.5 py-1 rounded-sm mb-3">
              {isEntertainment ? 'LAW ELITE ENTERTAINMENT' : 'LAW ELITE COVERAGE'}
            </span>
            <h1 className="font-serif text-4xl md:text-6xl font-black tracking-tight leading-[1.02] text-white mt-2 uppercase">
              {category.pillarTitle || category.name}
            </h1>
            {category.description && (
              <p className="text-lg md:text-xl text-slate-300 max-w-2xl leading-relaxed mt-4 font-serif">
                {category.description}
              </p>
            )}
          </div>
        </section>

        {category.descriptionHtml && (
          <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-10">
            <div
              className="prose-legal max-w-3xl"
              dangerouslySetInnerHTML={{ __html: unwrapRetiredLinks(introHtml) }}
            />
          </div>
        )}

        <KeyLegalTerms
          title={`Key Terms in ${category.name}`}
          terms={getKeyLegalTermsForCategory(categorySlug)}
        />

        {category.descriptionHtml && (
          <div className="container mx-auto px-4 sm:px-6 max-w-7xl pb-10">
            <div
              className="prose-legal max-w-3xl"
              dangerouslySetInnerHTML={{ __html: unwrapRetiredLinks(restOfDescriptionHtml) }}
            />
            {faqPairs.length > 0 && (
              <div className="prose-legal max-w-3xl mt-2">
                <FrequentlyAskedQuestions pairs={faqPairs} />
              </div>
            )}
          </div>
        )}

        {entityTypes && (
          <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-10 border-b border-slate-200">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-serif text-2xl font-black text-slate-900 tracking-tight uppercase">Browse {category.name} Catalog</h2>
              <Link href="/entertainment" className="text-[12px] font-black uppercase tracking-wider text-[#E13131] hover:underline transition-colors">
                Full Directory →
              </Link>
            </div>
            <EntertainmentTypeHub entities={entities} />
          </div>
        )}

        {spotlightLead && (
          <div className="container mx-auto px-4 sm:px-6 max-w-7xl pb-10">
            <div className="flex items-center gap-2 mb-6 border-b-2 border-slate-900 pb-2">
              <span className="w-2.5 h-6 bg-[#E13131] inline-block" />
              <span className="font-serif text-xl font-black uppercase tracking-tight text-slate-900">
                FEATURED SPOTLIGHT · {category.name}
              </span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-7">
                <StoryCard article={spotlightLead} variant="lead" priority />
              </div>
              <div className="lg:col-span-5 bg-slate-50 border border-slate-200 p-4 rounded-sm">
                <LatestRail articles={spotlightSecondary} title={`More in ${category.name}`} />
              </div>
            </div>
          </div>
        )}

        {/* Moved below the featured spotlight -- an empty ad slot above the
            fold, before any real content, pushed the featured article out of
            the initial viewport. */}
        <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-6">
          <AdSlot slotId={CATEGORY_AD_SLOT_ID} format="horizontal" placement="category-hero" fullWidthResponsive minHeight="100px" />
        </div>

        {categorySlug === 'law-school-success' && (
          <div className="container mx-auto px-4 sm:px-6 max-w-7xl pb-10 space-y-10">
            <LawSchoolStartHere />
            <StudyHourPlanner />
          </div>
        )}

        {categorySlug === 'law-school-success' ? (
          <div className="container mx-auto px-4 sm:px-6 max-w-7xl pb-10">
            <LawSchoolTopicClusters />
          </div>
        ) : null}

        <CategoryContent
          categorySlug={categorySlug}
          categoryId={category.id}
          cmsArticles={cmsArticles}
          bundledArticles={bundledForSpotlight.map(({ content, ...card }: any) => card)}
          excludeSlugs={spotlightExcludeSlugs}
        />

        {/* Reference/appendix content -- external sources, author bio --
            moved below the article grid so the main educational text flows
            directly into the guides it's introducing, instead of an
            interruption right before them. Key Terms stays above (moved up
            for personal-injury-lawyer per an earlier, still-standing ask). */}
        {category.authoritativeSources && category.authoritativeSources.length > 0 && (
          <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-10">
            <div className="prose-legal max-w-3xl">
              <h2>Authoritative Sources &amp; Further Reading</h2>
              <ul>
                {category.authoritativeSources.map((s) => (
                  <li key={s.href}>
                    <a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a> — {s.note}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {category.descriptionHtml && (
          <div className="container mx-auto px-4 sm:px-6 max-w-7xl pb-10">
            <CategoryExpertiseByline categoryName={category.name} />
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
