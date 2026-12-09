/**
 * @file faq/page.tsx
 * @description Every common question in one place, plus a glossary of export
 * terms. The FAQPage structured data is built from exactly the questions shown,
 * across the general list and each audience's list.
 */

import type { Metadata } from 'next';
import { AUDIENCES, AUDIENCE_PAGES, FAQ, GLOSSARY } from '@/content/site';
import { breadcrumbJsonLd, faqPageJsonLd, jsonLdScriptProps, pageMetadata } from '@/lib/seo';
import { PATHS } from '@/lib/paths';
import { CtaBand, FaqList, Section, SectionHeading } from '../_components/marketing';

export const metadata: Metadata = pageMetadata({
  title: 'Frequently asked questions',
  description:
    'Answers about Baalvion Trade: what it is, who it is for, what works in the beta, pricing in rupees, HS codes, sanctions screening, customs brokers, data security and the API.',
  path: '/faq',
  keywords: ['Baalvion Trade FAQ', 'what is Baalvion Trade', 'HS code meaning', 'export compliance questions', 'landed cost meaning', 'Incoterms meaning'],
});

export default function FaqPage() {
  const all = [...FAQ, ...AUDIENCES.flatMap((a) => AUDIENCE_PAGES[a.id].faqs)];
  return (
    <>
      <script {...jsonLdScriptProps(faqPageJsonLd(all))} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'FAQ', path: '/faq' }]))} />
      <div className="flex flex-col bg-slate-950 text-slate-100">
        <Section className="pt-24">
          <SectionHeading
            as="h1"
            eyebrow="FAQ"
            title="Questions about Baalvion Trade"
            lede="Plain answers about what the platform does today, what is coming, what it costs and how your data is handled. If your question is not here, contact us."
          />
          <FaqList faqs={FAQ} />
        </Section>

        {AUDIENCES.map((a, i) => (
          <Section key={a.id} id={a.id} tone={i % 2 === 0 ? 'muted' : 'plain'}>
            <SectionHeading eyebrow={a.navLabel} title={`For ${a.name.toLowerCase()}`} />
            <FaqList faqs={AUDIENCE_PAGES[a.id].faqs} />
          </Section>
        ))}

        <Section id="glossary">
          <SectionHeading eyebrow="Glossary" title="Trade terms explained" lede="Words you will meet on an international shipment, in one sentence each. Country-specific terms are marked." />
          <dl className="grid gap-5 md:grid-cols-2">
            {GLOSSARY.map((g) => (
              <div key={g.question} className="rounded-2xl border border-white/10 bg-slate-900/50 p-6">
                <dt className="text-lg font-bold text-white">{g.question}</dt>
                <dd className="mt-2 text-sm text-slate-300 leading-relaxed">{g.answer}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <CtaBand
          title="Still have a question?"
          body="Write to us and a person on the team will reply, usually within one business day."
          primary={{ label: 'Contact us', href: PATHS.CONTACT }}
          secondary={{ label: 'Create a free account', href: PATHS.GET_STARTED }}
        />
      </div>
    </>
  );
}
