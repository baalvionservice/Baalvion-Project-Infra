import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/media/Breadcrumbs';
import { SERVICE_DETAILS } from '@/lib/media/service-details';
import { CategoryArt } from '@/components/media/CategoryArt';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { ServiceCard } from '@/components/media/ServiceCard';
import { generateMetadata as seo } from '@/lib/seo';
import { categoryOf, SERVICES } from '@/lib/media/content';

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => SERVICES.find((s) => s.slug === slug);

export const dynamicParams = false;

export function generateStaticParams() {
  return SERVICES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const service = find((await params).slug);
  if (!service) return {};
  const status = service.available ? 'Open to creators and brands who work with Baalvion Media.' : 'Coming soon from Baalvion Media: register your interest.';
  return seo({
    title: service.name,
    description: service.summary.length < 90 ? `${service.summary} ${status}` : service.summary,
    path: `/marketplace/${service.slug}`,
  });
}

export default async function ServicePage({ params }: Props) {
  const service = find((await params).slug);
  if (!service) notFound();
  const category = categoryOf(service.category);
  const related = SERVICES.filter((s) => s.slug !== service.slug && s.category === service.category);
  const detail = SERVICE_DETAILS[service.slug];

  return (
    <main id="main-content" className="space-y-4 bg-[#121214] px-3 pb-16 text-white md:px-4">
      <Breadcrumbs trail={[['Services', '/marketplace'], [service.name, `/marketplace/${service.slug}`]]} />
      <section className={`relative overflow-hidden rounded-3xl bg-gradient-to-br px-6 py-20 md:px-14 md:py-28 ${category.gradient}`}>
        <CategoryArt art={category.art} className="absolute -right-6 top-1/2 h-72 w-72 -translate-y-1/2 opacity-60 md:right-16 md:opacity-100" />
        <div className="relative max-w-2xl">
          <p className="text-sm font-bold uppercase tracking-widest text-white/80">
            {service.category} · {service.available ? 'Available' : 'Coming soon'}
          </p>
          <h1 className="mt-4 text-4xl md:text-6xl">{service.name}</h1>
          <p className="mt-5 text-lg">{service.summary}</p>
        </div>
      </section>

      {detail && (
        <section aria-label="What this service includes" className="grid gap-8 px-3 py-10 md:grid-cols-3 md:px-10">
          {([['What you get', detail.gets], ['What we need from you', detail.needs], ['What to know', detail.limits]] as const).map(([title, items]) => (
            <div key={title}>
              <h2 className="text-2xl">{title}</h2>
              <ul className="mt-4 divide-y divide-white/15 border-y border-white/15">
                {items.map((item) => <li key={item} className="py-3 text-zinc-300">{item}</li>)}
              </ul>
            </div>
          ))}
        </section>
      )}

      <section className="grid gap-8 rounded-3xl bg-[#1d1d20] p-6 md:grid-cols-2 md:p-14">
        <div>
          <h2 className="text-3xl">{service.available ? 'Ask for this service' : 'Register interest'}</h2>
          <p className="mt-3 text-zinc-400">
            Helps with: {service.benefits.join(', ').toLowerCase()}. Tell us what you need. No payment is taken.
          </p>
        </div>
        <div className="rounded-3xl bg-white p-6">
          <EnquiryForm type="service" topic={service.name} />
        </div>
      </section>

      {related.length > 0 && (
        <section className="container mx-auto pt-10">
          <h2 className="mb-6 text-3xl">Related services</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((s) => <ServiceCard key={s.slug} service={s} />)}
          </div>
        </section>
      )}
    </main>
  );
}
