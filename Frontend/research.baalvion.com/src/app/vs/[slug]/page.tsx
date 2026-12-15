import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/JsonLd';
import { site } from '@/config/site';
import { FACTS_CHECKED, rivals } from '@/content/visibility';

export const dynamicParams = false;
export const generateStaticParams = () => rivals.map((r) => ({ slug: r.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const r = rivals.find((x) => x.slug === slug);
  if (!r) return {};
  return {
    title: `Baalvion Research vs ${r.name}: an honest comparison`,
    description: `How Baalvion Research and ${r.name} differ, where ${r.name} is stronger, where we are, and who should pick which. Facts checked ${FACTS_CHECKED}.`,
    alternates: { canonical: `/vs/${r.slug}` },
  };
}

export default async function Vs({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = rivals.find((x) => x.slug === slug);
  if (!r) notFound();
  return (
    <>
    <section className="page-hero"><div className="wrap about-hero"><span className="kicker">Compare</span><h1>Baalvion Research vs {r.name}</h1><p>Facts checked {FACTS_CHECKED}. We say where {r.name} is stronger.</p></div></section>
    <div className="wrap narrow prose section">
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', name: `Baalvion Research vs ${r.name}`, dateModified: '2026-12-15', publisher: { '@type': 'Organization', name: site.company, url: site.companyUrl } }} />
      <p className="muted">Facts checked {FACTS_CHECKED}. We wrote this ourselves, so we say where {r.name} is stronger. Prices are left out because they change often; check <a href={r.site} rel="noopener noreferrer nofollow">{r.name}’s own site</a>.</p>
      <h2>What {r.name} is</h2>
      <p>{r.what}</p>
      <h2>Where {r.name} is stronger</h2>
      <ul>{r.theyAreStronger.map((x) => <li key={x}>{x}</li>)}</ul>
      <h2>Where Baalvion Research is stronger</h2>
      <ul>{r.weAreStronger.map((x) => <li key={x}>{x}</li>)}</ul>
      <h2>Who should pick which</h2>
      <ul>
        <li><b>Pick {r.name} if:</b> {r.pickThemIf}</li>
        <li><b>Pick Baalvion Research if:</b> {r.pickUsIf}</li>
      </ul>
      <p>Many creators use more than one tool. You can <Link href="/explore">try Baalvion Research free</Link> and compare for yourself. See also our <Link href="/methodology">methodology</Link> and <Link href="/features">features</Link>.</p>
      <p className="muted">Spotted something out of date? Tell us at <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a> and we will fix it.</p>
    </div>
    </>
  );
}
