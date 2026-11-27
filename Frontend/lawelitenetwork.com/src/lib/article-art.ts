import { articleArtDataUri, personSilhouetteDataUri } from '@baalvion/illustrations';
import bundledSlugs from '@/data/bundled-article-slugs.json';
import coverSlugs from '@/data/article-cover-slugs.json';

const SITE = process.env.NEXT_PUBLIC_APP_URL || 'https://www.lawelitenetwork.com';
// `pnpm run generate:article-art` (wired into `build`) writes one PNG per bundled
// article and the matching slug list below — see scripts/generate-article-art.ts.
// A generated list, not a filesystem check (which would pull Node's `fs` into the
// client bundle of every caller) and not getAllArticles() (which would pull every
// article body into it).
const BUNDLED_ARTICLE_SLUGS = new Set<string>(bundledSlugs);
// Designed covers in public/article-covers/<slug>.jpg; they replace the generated art.
const COVER_SLUGS = new Set<string>(coverSlugs);

/**
 * Resolves an article's real featured image (from the CMS, law-service, or bundled
 * data — whatever field a given source uses), then the pre-generated static PNG for
 * bundled articles (a real crawlable raster URL, required for og:image/NewsArticle.image
 * — social crawlers don't reliably fetch SVG data URIs), and only falls back to the
 * inline SVG data URI when neither exists. Never falls back to a stock/placeholder image.
 *
 * ALWAYS pass the full article object straight through (`resolveArticleImage(article)`).
 * Every field below is optional, so TypeScript will not warn if a caller hand-picks a
 * subset instead (e.g. `resolveArticleImage({ title, category, id })`) — but silently
 * dropping `featuredImage`/`slug` is exactly what makes this fall through to the generic
 * illustration for an article that actually has a real uploaded photo elsewhere on the
 * site. That happened once already (the /author/[slug] guide grid) and read as "images
 * are broken" rather than "an editor forgot a field." If you only have a few fields on
 * hand (a differently-shaped API response), spread them explicitly: `{ ...source,
 * featuredImage: source.real_image_field }` — never construct a bespoke literal that
 * quietly omits `featuredImage` or `slug`.
 */
export function resolveArticleImage(article: {
  featuredImage?: string | null;
  cover_image?: string | null;
  image_url?: string | null;
  title?: string | null;
  category?: { name?: string } | null;
  subcategory?: { name?: string } | null;
  id?: string | number | null;
  slug?: string | null;
  imageSeed?: string | null;
} | null | undefined): string {
  const real = article?.featuredImage || article?.cover_image || article?.image_url;
  if (real) return real;

  if (article?.slug && COVER_SLUGS.has(article.slug)) {
    return `${SITE}/article-covers/${article.slug}.jpg`;
  }

  if (article?.slug && BUNDLED_ARTICLE_SLUGS.has(article.slug)) {
    return `${SITE}/article-art/${article.slug}.png`;
  }

  const seed = String(article?.imageSeed || article?.id || article?.slug || 'law-elite-network');
  return articleArtDataUri({
    title: article?.title || 'Law Elite Network',
    category: article?.category?.name || article?.subcategory?.name || 'Law',
    seed,
  });
}

/** Resolves a person's real avatar/profile photo, falling back to an abstract silhouette. */
export function resolvePersonImage(person: {
  avatarUrl?: string | null;
  profileImage?: string | null;
  avatar?: string | null;
  name?: string | null;
  id?: string | number | null;
  avatarSeed?: string | null;
} | null | undefined): string {
  const real = person?.avatarUrl || person?.profileImage || person?.avatar;
  if (real) return real;

  const seed = String(person?.avatarSeed || person?.id || person?.name || 'law-elite-network');
  return personSilhouetteDataUri({ name: person?.name || 'Law Elite Network', seed });
}
