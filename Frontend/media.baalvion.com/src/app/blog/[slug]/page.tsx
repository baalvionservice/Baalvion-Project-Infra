import Link from 'next/link';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/media/JsonLd';
import { Breadcrumbs } from '@/components/media/Breadcrumbs';
import { Photo } from '@/components/media/Photo';
import { generateMetadata as seo, SITE_URL } from '@/lib/seo';
import { ARTICLES } from '@/lib/media/articles';

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => ARTICLES.find((a) => a.slug === slug);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const dynamicParams = false;

export function generateStaticParams() {
  return ARTICLES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const article = find((await params).slug);
  if (!article) return {};
  return seo({ title: article.title, description: article.summary, path: `/blog/${article.slug}`, ogImage: article.picture.src.src });
}

export default async function BlogArticlePage({ params }: Props) {
  const article = find((await params).slug);
  if (!article) notFound();
  const others = ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3);

  return (
    <main id="main-content" className="bg-white pb-16 text-slate-900">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: article.title,
          description: article.summary,
          image: `${SITE_URL}${article.picture.src.src}`,
          datePublished: article.published,
          dateModified: article.checked,
          author: { '@id': `${SITE_URL}/#organization` },
          publisher: { '@id': `${SITE_URL}/#organization` },
          mainEntityOfPage: `${SITE_URL}/blog/${article.slug}`,
        }}
      />
      <header className="bg-[#0d0b18] text-white">
        <Breadcrumbs trail={[['Blog', '/blog'], [article.title, `/blog/${article.slug}`]]} />
        <div className="mx-auto max-w-3xl px-5 py-14 md:py-20">
          <h1 className="text-4xl leading-[1.12] tracking-tight md:text-5xl">{article.title}</h1>
          <p className="mt-5 text-lg leading-relaxed text-white/70">{article.summary}</p>
          <p className="mt-6 text-sm text-white/55">
            By Baalvion Media · <time dateTime={article.published}>{day(article.published)}</time>
          </p>
        </div>
      </header>
      <div className="mx-auto mt-10 max-w-3xl px-5">
        <Photo picture={article.picture} className="aspect-[3/2] !rounded-none" sizes="(min-width: 800px) 768px, 100vw" priority />
      </div>
      <article className="mx-auto max-w-3xl px-5 py-10">
        {article.sections.map((section) => (
          <section key={section.heading} className="mb-10 border-t border-slate-900 pt-6">
            <h2 className="text-2xl">{section.heading}</h2>
            {section.text?.map((text) => <p key={text} className="mt-3 leading-relaxed text-slate-700">{text}</p>)}
            {section.list && (
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-slate-700">
                {section.list.map((item) => <li key={item}>{item}</li>)}
              </ul>
            )}
          </section>
        ))}
        <footer className="border-t pt-6 text-sm text-slate-600">
          <p>Checked against these pages on {day(article.checked)}. Rules change, and this is general information, not legal advice.</p>
          <ul className="mt-2 space-y-1">
            {article.sources.map(([name, url]) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-violet-700 underline">{name}</a>
              </li>
            ))}
          </ul>
        </footer>
      </article>
      <nav aria-label="More articles" className="mx-auto max-w-3xl px-5">
        <h2 className="text-2xl">More articles</h2>
        <ul className="mt-4 divide-y divide-slate-200 border-y border-slate-900">
          {others.map((other) => (
            <li key={other.slug}>
              <Link href={`/blog/${other.slug}`} className="block py-4 hover:text-violet-700">{other.title}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
