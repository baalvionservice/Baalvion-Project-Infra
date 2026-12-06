import Link from 'next/link';
import { notFound } from 'next/navigation';
import { guide, GUIDES } from '@/lib/guides';
import { meta } from '@/lib/site';

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const g = guide((await params).slug);
  return g ? meta(`/help/${g.slug}`, g.title, g.summary) : {};
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const g = guide((await params).slug);
  if (!g) notFound();
  return (
    <article className="max-w-2xl space-y-6">
      <p><Link className="link" href="/help">All guides</Link></p>
      <header><h1 className="text-[30px]">{g.title}</h1><p className="mt-2 text-muted">{g.summary}</p></header>
      <ol className="list-decimal space-y-3 pl-5">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      {g.notes && <section><h2 className="text-[17px]">Good to know</h2><ul className="mt-2 list-disc space-y-1.5 pl-5">{g.notes.map((n) => <li key={n}>{n}</li>)}</ul></section>}
      {g.more && <p className="flex flex-wrap gap-4">{g.more.map((m) => <Link key={m.href} className="link" href={m.href}>{m.label}</Link>)}</p>}
    </article>
  );
}
