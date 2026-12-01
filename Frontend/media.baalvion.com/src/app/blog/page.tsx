import Link from 'next/link';
import { Hero, wrap } from '@/components/media/Enterprise';
import { Photo } from '@/components/media/Photo';
import { generateMetadata as seo } from '@/lib/seo';
import { ARTICLES } from '@/lib/media/articles';
import { PHOTOS } from '@/lib/media/photos';

export const metadata = seo({
  title: 'Blog',
  description: 'Articles for creators and rights owners on YouTube monetisation, networks, Content ID, search, retention and channel setup.',
  path: '/blog',
});

export default function BlogPage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="Blog"
        title="How the platforms really work."
        intro="Written for creators and rights owners, with the official sources linked on every article."
        trail={[['Blog', '/blog']]}
        picture={PHOTOS.cityPhotographer}
        primary={null}
        secondary={null}
      />
      <ul className={`${wrap} grid gap-x-10 gap-y-14 py-20 sm:grid-cols-2 lg:grid-cols-3`}>
        {ARTICLES.map((article) => (
          <li key={article.slug}>
            <Link href={`/blog/${article.slug}`} className="group block">
              <Photo picture={{ ...article.picture, alt: '' }} className="aspect-[3/2] !rounded-none" sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" />
              <h2 className="mt-5 text-xl group-hover:text-violet-700">{article.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{article.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
