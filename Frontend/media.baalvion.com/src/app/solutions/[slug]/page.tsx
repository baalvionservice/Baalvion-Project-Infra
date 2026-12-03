import { notFound } from 'next/navigation';
import Link from 'next/link';
import { columns, Enquire, Faqs, Hero, OnThisPage, Process, ServiceEntry, Standards, wrap } from '@/components/media/Enterprise';
import { JsonLd } from '@/components/media/JsonLd';
import { generateMetadata as seo, SITE_URL } from '@/lib/seo';
import { SERVICES } from '@/lib/media/content';
import { labelOf, SOLUTIONS } from '@/lib/media/solutions';
import { NETWORK_STATUS } from '@/lib/media/story';

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => SOLUTIONS.find((s) => s.slug === slug);

export const dynamicParams = false;

export function generateStaticParams() {
  return SOLUTIONS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const solution = find((await params).slug);
  if (!solution) return {};
  const title = `${labelOf(solution.category)} services`;
  return seo({ title, description: solution.intro, path: `/solutions/${solution.slug}` });
}

export default async function SolutionPage({ params }: Props) {
  const solution = find((await params).slug);
  if (!solution) notFound();

  const services = SERVICES.filter((s) => s.category === solution.category);
  const groups = solution.groups
    ? solution.groups.map((g) => ({ id: g.name.toLowerCase().replaceAll(' ', '-'), name: g.name, text: g.text, services: g.services.map((slug) => SERVICES.find((s) => s.slug === slug)!) }))
    : [{ id: 'services', name: 'What we deliver', text: 'Each engagement is scoped and agreed in writing before work begins.', services }];
  const others = SOLUTIONS.filter((s) => s.slug !== solution.slug);
  const label = labelOf(solution.category);

  return (
    <main id="main-content" className="bg-white text-slate-900">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: label,
          description: solution.intro,
          url: `${SITE_URL}/solutions/${solution.slug}`,
          provider: { '@id': `${SITE_URL}/#organization` },
        }}
      />
      <Hero
        eyebrow={label}
        title={<><span className="block">{solution.headline[0]}</span>{' '}<span className="block">{solution.headline[1]}</span></>}
        intro={solution.intro}
        trail={[['Services', '/marketplace'], [label, `/solutions/${solution.slug}`]]}
        picture={solution.picture}
      />
      <OnThisPage items={[...groups.map((g): [string, string] => [g.name, g.id]), ['How it works', 'process'], ['Standards', 'standards'], ['Questions', 'questions']]} />

      {groups.map((group, index) => (
        <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className={`${wrap} ${columns} scroll-mt-32 border-b border-slate-200 py-20`}>
          <div>
            <p className="text-xs font-semibold tracking-[0.22em] text-violet-700">{String(index + 1).padStart(2, '0')}</p>
            <h2 id={`${group.id}-title`} className="mt-4 text-3xl leading-tight">{group.name}</h2>
            <p className="mt-4 leading-relaxed text-slate-600">{group.text}</p>
          </div>
          <div>
            {group.services.map((service) => <ServiceEntry key={service.slug} service={service} />)}
          </div>
        </section>
      ))}

      <Process title="How it works" steps={solution.process} />
      <Standards items={solution.standards} note={solution.slug === 'rights-and-security' ? NETWORK_STATUS : undefined} />
      <Faqs items={solution.faqs} />
      <Enquire topic={label} text="Tell us about your channel, catalog or campaign and what you need. Our team responds by email." />

      <nav aria-label="Other services" className="border-t border-slate-200 bg-[#f4f3f7] py-14">
        <div className={wrap}>
          <h2 className="text-2xl">Explore other services</h2>
          <ul className="mt-6 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-4">
            {others.map((other) => (
              <li key={other.slug} className="border-t border-slate-300">
                <Link href={`/solutions/${other.slug}`} className="block py-4 font-semibold hover:text-violet-700">
                  {labelOf(other.category)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </main>
  );
}
