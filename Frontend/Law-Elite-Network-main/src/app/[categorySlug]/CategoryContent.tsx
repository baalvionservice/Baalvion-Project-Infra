"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { articlesPublicApi } from '@/lib/api/client';
import { ArticleCard } from '@/components/knowledge/ArticleCard';
import { AdSlot } from '@/components/ads/AdSlot';
import { FileText } from 'lucide-react';

// Same literal-vs-import note as ArticleSidebar.tsx's SIDEBAR_AD_SLOT_ID.
const CATEGORY_SIDEBAR_AD_SLOT_ID = '4123514154';

interface CategoryContentProps {
  categorySlug: string;
  categoryId: string;
  /** CMS-authored articles for this category, fetched server-side by the parent page (see [categorySlug]/page.tsx). */
  cmsArticles?: any[];
  /** Bundled articles for this category, resolved server-side: importing the article corpus here would ship every article body to the browser. */
  bundledArticles?: any[];
  /** Slugs already shown in the page's lead+rail spotlight above this grid — excluded here so the same guide never appears twice on one page. */
  excludeSlugs?: string[];
}

/**
 * Article grid for a practice-area page. The masthead (H1, description) is
 * rendered server-side by the parent page — this piece stays client-only
 * because it merges in the live law-service article list on mount.
 */
export function CategoryContent({ categorySlug, categoryId, cmsArticles = [], bundledArticles = [], excludeSlugs = [] }: CategoryContentProps) {
  const [apiArticles, setApiArticles] = useState<any[]>([]);
  const [articlesLoading, setArticlesLoading] = useState(true);

  useEffect(() => {
    // CMS-only categories (entertainment pillar: movies, music, television, streaming,
    // celebrity-news) use a synthetic string id like "cms-cat-movies" -- there is no
    // matching numeric category_id in law-service's legacy Article model, so this
    // fetch would always 500 there. Skip it; cmsArticles/bundledArticles already
    // cover those categories.
    if (!categoryId || !Number.isFinite(Number(categoryId))) {
      setArticlesLoading(false);
      return;
    }
    articlesPublicApi
      .list({ categoryId, sortBy: 'views', order: 'desc', status: 'published' })
      .then((r) => setApiArticles(r.data?.data?.items || r.data?.data || []))
      .catch(() => {})
      .finally(() => setArticlesLoading(false));
  }, [categoryId]);

  // Bundled articles for this category are the baseline; CMS (admin-authored, incl.
  // uploaded featured images) wins on a slug collision, then law-service results.
  const articles = useMemo(() => {
    const bundled = bundledArticles;
    const seen = new Set<string>();
    const exclude = new Set(excludeSlugs);
    const combined = [...cmsArticles, ...apiArticles, ...bundled].filter((a) => {
      if (!a?.slug || seen.has(a.slug) || exclude.has(a.slug)) return false;
      seen.add(a.slug);
      return true;
    });
    return combined;
  }, [cmsArticles, apiArticles, bundledArticles, excludeSlugs]);

  return (
    <div className="container mx-auto px-4 sm:px-6 max-w-7xl pt-10">
      <div className="flex items-center justify-between border-b-4 border-[#E13131] pb-2.5 mb-8">
        <div className="flex items-center gap-3">
          <span className="w-3 h-7 bg-[#E13131] inline-block" />
          <h2 className="font-serif text-2xl md:text-3xl font-black text-slate-900 uppercase tracking-tight m-0">
            LATEST ARTICLES &amp; REPORTS
          </h2>
        </div>
        <span className="text-[11px] font-black uppercase tracking-widest bg-slate-900 text-white px-3 py-1 rounded-sm">
          {articles.length} {articles.length === 1 ? 'STORY' : 'STORIES'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-10">
        <div className="lg:col-span-8">
          {articlesLoading && articles.length === 0 ? (
            <div className="grid gap-x-5 gap-y-10" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 240px))' }}>
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="space-y-3">
                  <div className="aspect-[4/3] rounded-lg bg-slate-100 animate-pulse" />
                  <div className="h-4 w-2/3 bg-slate-100 rounded animate-pulse" />
                  <div className="h-4 w-full bg-slate-50 rounded animate-pulse" />
                </div>
              ))}
            </div>
          ) : articles.length > 0 ? (
            <div className="grid gap-x-5 gap-y-10" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 240px))' }}>
              {articles.map((article) => (
                <ArticleCard key={article.id || article.slug} article={article} />
              ))}
            </div>
          ) : (
            <div className="py-24 text-center space-y-5 border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
              <FileText className="w-12 h-12 text-slate-300 mx-auto" />
              <div className="space-y-1.5">
                <h4 className="font-headline text-xl font-bold text-slate-900">No articles yet</h4>
                <p className="text-sm text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Guides for this practice area are being added.
                </p>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4">
          <div className="lg:sticky lg:top-24">
            <AdSlot
              slotId={CATEGORY_SIDEBAR_AD_SLOT_ID}
              format="rectangle"
              placement="category-sidebar"
              minHeight="250px"
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
