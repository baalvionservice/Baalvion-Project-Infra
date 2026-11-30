import { Enquire, Faqs, Hero, OnThisPage, Section } from '@/components/media/Enterprise';
import { TrustBand } from '@/components/media/TrustBand';
import { generateMetadata as seo } from '@/lib/seo';
import { CATALOG_FAQS, CATALOG_OWNERS, CATALOG_SERVICES } from '@/lib/media/business';
import { PHOTOS } from '@/lib/media/photos';
import { NETWORK_STATUS } from '@/lib/media/story';

export const metadata = seo({
  title: 'For business',
  description: 'Rights management, copyright enforcement, channel management and branded content for broadcasters, labels, studios and rights holders.',
  path: '/business',
});

export default function BusinessPage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="For business"
        title="Rights and channel management for your catalog."
        intro="Baalvion Media provides rights management, copyright enforcement, channel management and branded content for organisations that own video and music catalogs."
        trail={[['For business', '/business']]}
        picture={PHOTOS.archive}
        primary={['Request a catalog assessment', '#enquire']}
        secondary={['Our services', '#services']}
      />
      <TrustBand />
      <OnThisPage items={[['Catalog services', 'services'], ['YouTube status', 'status'], ['Questions', 'questions'], ['Assessment', 'enquire']]} />

      <Section id="services" title="Catalog services">
        <ol>
          {CATALOG_SERVICES.map((service, index) => (
            <li key={service.title} className="grid gap-x-8 gap-y-2 border-t border-slate-900 py-8 sm:grid-cols-[3rem_1fr]">
              <p aria-hidden="true" className="text-sm font-semibold text-violet-700">{String(index + 1).padStart(2, '0')}</p>
              <div>
                <h3 className="text-2xl">{service.title}</h3>
                <p className="mt-3 max-w-2xl leading-relaxed text-slate-600">{service.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-slate-500">For {CATALOG_OWNERS.join(', ').toLowerCase()}.</p>
      </Section>

      <Section id="status" title="YouTube partnership status" shaded>
        <p className="max-w-2xl border-t border-slate-900 pt-6 text-xl leading-relaxed text-slate-700">{NETWORK_STATUS}</p>
      </Section>

      <Faqs items={CATALOG_FAQS} />
      <Enquire topic="Catalog assessment" text="Share the content type, catalog size, territories where you hold rights and current distribution platforms. Our team responds by email." />
    </main>
  );
}
