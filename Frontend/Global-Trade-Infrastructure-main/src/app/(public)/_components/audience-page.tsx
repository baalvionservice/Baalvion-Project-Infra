/**
 * @file audience-page.tsx
 * @description One layout for the audience pages (/exporters, /customs-brokers,
 * /developers). Copy comes from AUDIENCE_PAGES in src/content/site.ts; this
 * file also emits the page's Service, Breadcrumb and FAQPage structured data so
 * the visible text and the markup can never drift apart.
 */

import type { Metadata } from 'next';
import { AUDIENCES, AUDIENCE_PAGES, FEATURES, STAGE, type Audience } from '@/content/site';
import { breadcrumbJsonLd, faqPageJsonLd, jsonLdScriptProps, pageMetadata, serviceJsonLd } from '@/lib/seo';
import { PATHS } from '@/lib/paths';
import { BeforeAfter, CtaBand, CtaButtons, FaqList, FeatureGrid, Section, SectionHeading, Steps } from './marketing';

function audienceOf(id: Audience['id']): Audience {
  const a = AUDIENCES.find((x) => x.id === id);
  if (!a) throw new Error(`unknown audience ${id}`);
  return a;
}

export function audienceMetadata(id: Audience['id']): Metadata {
  const page = AUDIENCE_PAGES[id];
  return pageMetadata({ title: page.title, description: page.metaDescription, path: audienceOf(id).path, keywords: page.keywords });
}

export function AudiencePageView({ id }: { id: Audience['id'] }) {
  const page = AUDIENCE_PAGES[id];
  const audience = audienceOf(id);
  const features = FEATURES.filter((f) => f.audiences.includes(id));
  const isApi = id === 'developers';
  const primary = isApi
    ? { label: 'Register for early access', href: `${PATHS.CONTACT}?topic=api` }
    : { label: 'Create a free account', href: PATHS.GET_STARTED };

  return (
    <>
      <script {...jsonLdScriptProps(serviceJsonLd({ name: page.title, description: page.metaDescription, path: audience.path, audience: audience.name }))} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: audience.name, path: audience.path }]))} />
      <script {...jsonLdScriptProps(faqPageJsonLd(page.faqs))} />
      <div className="flex flex-col bg-slate-950 text-slate-100">
        <section className="relative px-4 md:px-10 pt-20 pb-20 md:pt-28 border-b border-white/5">
          <div className="max-w-6xl mx-auto space-y-7">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">
              For {audience.name.toLowerCase()} · {STAGE.label}
            </p>
            <h1 className="max-w-4xl text-4xl md:text-6xl font-black tracking-tight leading-[1.05] text-white">{page.headline}</h1>
            <p className="max-w-3xl text-lg md:text-xl text-slate-300 leading-relaxed">{page.intro}</p>
            <CtaButtons primary={primary} secondary={{ label: 'See pricing', href: PATHS.PRICING }} />
          </div>
        </section>

        <Section tone="muted">
          <SectionHeading eyebrow="Who this is for" title={audience.who} lede={audience.problem} />
        </Section>

        <Section>
          <SectionHeading eyebrow="What changes" title="Before and after Baalvion Trade" />
          <BeforeAfter rows={page.beforeAfter} />
        </Section>

        <Section tone="muted">
          <SectionHeading eyebrow="How to start" title="Getting started" />
          <Steps steps={page.steps} />
        </Section>

        <Section>
          <SectionHeading
            eyebrow="Features"
            title={isApi ? 'What the API will cover' : 'What you can use'}
            lede="Each feature is labelled: available in the beta today, or coming soon."
          />
          <FeatureGrid features={features} />
        </Section>

        <Section tone="muted">
          <SectionHeading eyebrow="Questions" title={`Questions from ${audience.name.toLowerCase()}`} />
          <FaqList faqs={page.faqs} />
        </Section>

        <CtaBand
          title={isApi ? 'Build trade compliance into your product' : 'Try it on your next shipment'}
          body={isApi ? 'Tell us what you are building and we will invite you to the sandbox first.' : STAGE.description}
          primary={primary}
          secondary={{ label: 'Read all FAQs', href: '/faq' }}
        />
      </div>
    </>
  );
}
