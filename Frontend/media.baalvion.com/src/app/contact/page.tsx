import { columns, Facts, Hero, wrap } from '@/components/media/Enterprise';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { generateMetadata as seo } from '@/lib/seo';
import { SERVICES } from '@/lib/media/content';
import { COMPANY } from '@/lib/media/company';
import { PHONE } from '@/lib/media/network';
import { PHOTOS } from '@/lib/media/photos';
import { COMPANY_FACTS } from '@/lib/media/trust';

export const metadata = seo({
  title: 'Contact',
  description: 'Email or write to Baalvion Media about creator services, brand campaigns, copyright concerns or your personal data.',
  path: '/contact',
});

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { service: slug } = await searchParams;
  const service = SERVICES.find((s) => s.slug === slug);

  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="Contact"
        title={service ? service.name : 'Talk to our team.'}
        intro={service ? 'Tell us what you need and our team will reply by email.' : 'Creators, brands, rights holders and platform teams are welcome.'}
        trail={[['Contact', '/contact']]}
        picture={PHOTOS.planning}
        primary={['Send a message', '#enquire']}
        secondary={['Email us', `mailto:${COMPANY.email}`]}
      />

      <section id="enquire" aria-labelledby="enquire-title" className="scroll-mt-24 border-b border-slate-200 py-20">
        <div className={`${wrap} ${columns}`}>
          <div>
            <h2 id="enquire-title" className="text-3xl md:text-4xl">Send a message</h2>
            <p className="mt-4 leading-relaxed text-slate-600">We will never ask for your password or a sign-in code. Do not send them to anyone.</p>
          </div>
          <div className="max-w-xl">
            <EnquiryForm key={slug ?? 'contact'} type={service ? 'service' : 'contact'} topic={service?.name} />
          </div>
        </div>
      </section>

      <section aria-labelledby="company-title" className="bg-[#f4f3f7] py-20">
        <div className={`${wrap} ${columns}`}>
          <h2 id="company-title" className="text-3xl md:text-4xl">Company details</h2>
          <Facts
            items={[
              ...COMPANY_FACTS.map(([label, value]): [string, React.ReactNode] => [
                label,
                label === 'Email' ? <a href={`mailto:${value}`} className="underline underline-offset-4">{value}</a> : value,
              ]),
              ...(PHONE ? [['Phone', <a key="phone" href={`tel:${PHONE.replaceAll(' ', '')}`} className="underline">{PHONE}</a>] as [string, React.ReactNode]] : []),
            ]}
          />
        </div>
      </section>
    </main>
  );
}
