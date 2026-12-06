import { formatAddress, LEGAL_ENTITY_NAME, OPERATING_ADDRESS } from '@baalvion/company';
import Link from 'next/link';
import { PageHero, Section } from '@/components/home/sections';
import { meta } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

export const metadata = meta('/contact', 'Contact', `How to reach the team behind ${PRODUCT}: the support desk for questions about a report, your plan or a payment, and the registered company address.`);

export default function ContactPage() {
  const desk = Boolean(process.env.NEXT_PUBLIC_SUPPORT_WIDGET_URL);
  return (
    <div>
      <PageHero trail={[['Contact', '/contact']]} eyebrow="Contact" title="Talk to the team behind the product">Questions about a report, your plan or a payment go to one support desk. We answer by email.</PageHero>
      <Section tone="ground">
        <div className="mx-auto grid max-w-4xl gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-line bg-white p-8 shadow-card">
            <h2 className="text-[22px] font-semibold text-ink">Support</h2>
            <p className="mt-3 text-body">{desk ? 'Use the support button at the bottom of this page. Your message goes to our support desk and we answer by email.' : 'The support desk is not switched on yet. Please check back shortly.'}</p>
            <p className="mt-5 text-[14.5px] text-muted">Looking for an answer now? <Link href="/help" className="link">Read the help guides</Link>.</p>
          </section>
          <section className="rounded-2xl border border-line bg-white p-8 shadow-card">
            <h2 className="text-[22px] font-semibold text-ink">The company</h2>
            <p className="mt-3 font-semibold text-ink">{LEGAL_ENTITY_NAME}</p>
            <p className="mt-1 text-body">{formatAddress(OPERATING_ADDRESS)}</p>
            <p className="mt-5 text-[14.5px] text-muted"><Link href="/about" className="link">Company details</Link></p>
          </section>
        </div>
      </Section>
    </div>
  );
}
