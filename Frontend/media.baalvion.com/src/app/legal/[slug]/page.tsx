import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Article } from '@/components/media/Article';
import { generateMetadata as seo } from '@/lib/seo';
import { LEGAL_PAGES } from '@/lib/media/legal';

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => LEGAL_PAGES.find((p) => p.slug === slug);

export const dynamicParams = false;

export function generateStaticParams() {
  return LEGAL_PAGES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const page = find((await params).slug);
  if (!page) return {};
  // Remove noIndex once a lawyer has approved the text.
  return seo({ title: page.title, path: `/legal/${page.slug}`, noIndex: true });
}

export default async function LegalPage({ params }: Props) {
  const page = find((await params).slug);
  if (!page) notFound();

  return (
    <Article title={page.title} trail={[[page.title, `/legal/${page.slug}`]]} intro="Draft awaiting legal review. It is not yet in force." sections={page.sections}>
      <Link href="/contact" className="font-semibold text-primary underline">Contact us</Link>
    </Article>
  );
}
