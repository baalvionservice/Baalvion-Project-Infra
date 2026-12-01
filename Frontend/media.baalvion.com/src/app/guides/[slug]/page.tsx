import { notFound } from 'next/navigation';
import { Article } from '@/components/media/Article';
import { generateMetadata as seo } from '@/lib/seo';
import { GUIDES } from '@/lib/media/guides';

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => GUIDES.find((g) => g.slug === slug);

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const guide = find((await params).slug);
  if (!guide) return {};
  return seo({ title: guide.title, description: `${guide.summary} A free Baalvion Media guide for creators.`, path: `/guides/${guide.slug}` });
}

export default async function GuidePage({ params }: Props) {
  const guide = find((await params).slug);
  if (!guide) notFound();

  return (
    <Article title={guide.title} trail={[['Guides', '/guides'], [guide.title, `/guides/${guide.slug}`]]} intro={guide.summary} sections={guide.sections}>
      <p className="border-t pt-6 text-sm text-slate-600">
        General information, not legal advice. Platform rules change, so confirm with the official source:{' '}
        {guide.official.map(([name, url]) => (
          <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="mr-3 font-semibold text-violet-700 underline">{name}</a>
        ))}
      </p>
    </Article>
  );
}
