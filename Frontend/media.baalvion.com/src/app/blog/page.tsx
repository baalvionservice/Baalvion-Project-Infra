import Link from 'next/link';
import { PageIntro } from '@/components/media/PageIntro';
import { Photo } from '@/components/media/Photo';
import { generateMetadata as seo } from '@/lib/seo';
import { ARTICLES } from '@/lib/media/articles';

export const metadata = seo({
  title: 'Blog',
  description: 'Articles for creators and rights owners on YouTube monetisation, networks, Content ID, search, retention and channel setup.',
  path: '/blog',
});

export default function BlogPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="Blog" trail={[['Blog', '/blog']]}>
        How the platforms work, written for creators and rights owners, with the official sources linked.
      </PageIntro>
      <ul className="container mx-auto grid gap-4 px-4 pt-6 sm:grid-cols-2 md:px-6 lg:grid-cols-3">
        {ARTICLES.map((article) => (
          <li key={article.slug}>
            <Link href={`/blog/${article.slug}`} className="flex h-full flex-col rounded-3xl bg-[#1d1d20] p-4 hover:bg-[#26262b]">
              <Photo picture={article.picture} className="aspect-[3/2]" sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" />
              <h2 className="mt-4 px-2 text-xl">{article.title}</h2>
              <p className="mt-3 px-2 pb-2 text-sm text-zinc-400">{article.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
