import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Bullets, columns, Enquire, Faqs, Hero, OnThisPage, Process, wrap } from '@/components/media/Enterprise';
import { generateMetadata as seo } from '@/lib/seo';
import { SERVICES } from '@/lib/media/content';
import { SERVICE_DETAILS } from '@/lib/media/service-details';
import { inSentence, labelOf, solutionFor } from '@/lib/media/solutions';

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => SERVICES.find((s) => s.slug === slug);

export const dynamicParams = false;

export function generateStaticParams() {
  return SERVICES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const service = find((await params).slug);
  if (!service) return {};
  return seo({
    title: service.name,
    description: service.summary.length < 90 ? `${service.summary} Delivered by Baalvion Media on written terms.` : service.summary,
    path: `/marketplace/${service.slug}`,
  });
}

export default async function ServicePage({ params }: Props) {
  const service = find((await params).slug);
  if (!service) notFound();
  const solution = solutionFor(service.category);
  const detail = SERVICE_DETAILS[service.slug];
  const related = SERVICES.filter((s) => s.slug !== service.slug && s.category === service.category);
  const category = labelOf(service.category);

  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow={category}
        title={service.name}
        intro={service.summary}
        trail={[['Services', '/marketplace'], [category, `/solutions/${solution.slug}`], [service.name, `/marketplace/${service.slug}`]]}
        picture={solution.picture}
        secondary={[`All ${inSentence(service.category)} services`, `/solutions/${solution.slug}`]}
      />
      <OnThisPage items={[['Scope', 'scope'], ['How it works', 'process'], ['Questions', 'questions']]} />

      <section id="scope" aria-label="Scope" className="scroll-mt-32">
        {([['What you get', detail.gets], ['What we need from you', detail.needs], ['What to know', detail.limits]] as const).map(([title, items]) => (
          <div key={title} className={`${wrap} ${columns} border-b border-slate-200 py-12`}>
            <h2 className="text-2xl">{title}</h2>
            <div className="border-t border-slate-900 pt-6"><Bullets items={items} /></div>
          </div>
        ))}
      </section>

      <Process title="How it works" steps={solution.process} />
      <Faqs items={solution.faqs} />
      <Enquire topic={service.name} text="Tell us what you need and any deadline you are working to. Our team responds by email. No payment is taken here." />

      {related.length > 0 && (
        <nav aria-label="Related services" className="border-t border-slate-200 bg-[#f4f3f7] py-14">
          <div className={wrap}>
            <h2 className="text-2xl">Related services</h2>
            <ul className="mt-6 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((s) => (
                <li key={s.slug} className="border-t border-slate-300">
                  <Link href={`/marketplace/${s.slug}`} className="block py-4 font-semibold hover:text-violet-700">{s.name}</Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}
    </main>
  );
}
