import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { T } from '@/components/I18n';
import { articles, bySlug } from '@/content/help';

export const dynamicParams = false;
export const generateStaticParams = () => articles.map((a) => ({ slug: a.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = bySlug((await params).slug);
  return a ? { title: a.title, description: a.summary, alternates: { canonical: `/help/${a.slug}` } } : {};
}

export default async function HelpArticle({ params }: { params: Promise<{ slug: string }> }) {
  const a = bySlug((await params).slug);
  if (!a) notFound();
  return (
    <AppShell>
      <article className="wrap narrow section help-article">
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/help"><T k="help.title" /></Link><span aria-hidden="true"> › </span><span>{a.title}</span></nav>
        <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 44px)', marginTop: 10, letterSpacing: '-0.03em' }}>{a.title}</h1>
        <p className="note">{a.updated}</p>
        {a.body.map((b, i) => {
          if ('h' in b) return <h2 key={i}>{b.h}</h2>;
          if ('p' in b) return <p key={i}>{b.p}</p>;
          if ('ul' in b) return <ul key={i}>{b.ul.map((x) => <li key={x}>{x}</li>)}</ul>;
          return <p key={i} className="help-note">{b.note}</p>;
        })}
        {a.related.length > 0 && (
          <aside className="help-related"><h2>Related</h2><ul>{a.related.map((r) => <li key={r.href}><Link href={r.href}>{r.label}</Link></li>)}</ul></aside>
        )}
        <p style={{ marginTop: 28 }}><Link href="/help/contact"><T k="help.contact" /></Link></p>
      </article>
    </AppShell>
  );
}
