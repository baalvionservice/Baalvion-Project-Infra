/**
 * @file platform/page.tsx
 * @description Product overview: every feature with its status, how a shipment
 * flows through the product, how data is protected, and what the product does
 * not do. Written for a first-time visitor and for answer engines that need a
 * complete, accurate description. Copy comes from src/content/site.ts.
 */

import type { Metadata } from 'next';
import { FEATURES, HOW_IT_WORKS, ONE_LINER, STAGE, SUMMARY } from '@/content/site';
import { breadcrumbJsonLd, jsonLdScriptProps, pageMetadata, softwareApplicationJsonLd } from '@/lib/seo';
import { PATHS } from '@/lib/paths';
import { CtaBand, CtaButtons, FeatureGrid, Section, SectionHeading, Steps } from '../_components/marketing';

export const metadata: Metadata = pageMetadata({
  title: 'Product overview: HS codes, screening and export documents',
  description:
    'What Baalvion Trade does, feature by feature: HS code search and classification, OFAC, UN and EU party screening, shipment workspace and document storage and one search across all of them, plus duty and landed-cost estimates, tracking and an API coming soon.',
  path: '/platform',
  keywords: ['export compliance platform', 'HS code classification tool', 'party screening tool', 'export document management', 'shipment management for exporters'],
});

const SECURITY = [
  { title: 'Your company’s data stays separate', body: 'Every record belongs to one company account, and people only see the companies they belong to.' },
  { title: 'One secure sign-in', body: 'Accounts use Baalvion’s central sign-in with optional two-factor authentication.' },
  { title: 'Encrypted in transit', body: 'All traffic to trade.baalvion.com is served over HTTPS.' },
  { title: 'A record of who did what', body: 'Significant actions are written to an audit log you can rely on when a bank or auditor asks.' },
  { title: 'Backed up every night', body: 'The database is backed up daily and restores are tested.' },
  { title: 'Not for sale', body: 'We do not sell or rent your data. See the Privacy Policy for details.' },
];

const NOT_DOING = [
  'It does not file customs declarations. Your licensed customs broker or your own customs system still files them.',
  'It is not a freight booking marketplace and does not move goods.',
  'Sanctions screening supports your own checks; it is not legal advice or a guarantee.',
  'It does not hold or move money for your trades.',
];

export default function PlatformPage() {
  const available = FEATURES.filter((f) => f.status === 'available');
  const coming = FEATURES.filter((f) => f.status === 'coming');
  return (
    <>
      <script {...jsonLdScriptProps(softwareApplicationJsonLd())} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Product overview', path: '/platform' }]))} />
      <div className="flex flex-col bg-slate-950 text-slate-100">
        <Section className="pt-24">
          <SectionHeading as="h1" eyebrow="Product overview" title="What Baalvion Trade does" lede={ONE_LINER} />
          <p className="max-w-3xl text-slate-300 leading-relaxed mb-8">{SUMMARY}</p>
          <CtaButtons primary={{ label: 'Create a free account', href: PATHS.GET_STARTED }} secondary={{ label: 'See pricing', href: PATHS.PRICING }} />
        </Section>

        <Section tone="muted">
          <SectionHeading eyebrow="How a shipment flows" title="From order to delivery, in one record" />
          <Steps steps={HOW_IT_WORKS} />
        </Section>

        <Section>
          <SectionHeading eyebrow="Available in the beta" title="What you can use today" lede={STAGE.description} />
          <FeatureGrid features={available} />
        </Section>

        <Section tone="muted">
          <SectionHeading
            eyebrow="Coming soon"
            title="What we are building next"
            lede="These are being built for the full launch in early 2027. We will mark each one available here when beta users can rely on it."
          />
          <FeatureGrid features={coming} />
        </Section>

        <Section>
          <SectionHeading eyebrow="Security and data" title="How your trade data is protected" />
          <ul className="grid gap-5 md:grid-cols-3">
            {SECURITY.map((s) => (
              <li key={s.title} className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 space-y-2">
                <h3 className="font-bold text-white">{s.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{s.body}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section tone="muted">
          <SectionHeading eyebrow="Clear boundaries" title="What Baalvion Trade does not do" />
          <ul className="max-w-3xl list-disc space-y-3 pl-6 text-slate-300 leading-relaxed">
            {NOT_DOING.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Section>

        <CtaBand
          title="See it on your own shipment"
          body="Create a free account and add your next export. It is free while we are in beta."
          primary={{ label: 'Create a free account', href: PATHS.GET_STARTED }}
          secondary={{ label: 'Read the FAQ', href: '/faq' }}
        />
      </div>
    </>
  );
}
