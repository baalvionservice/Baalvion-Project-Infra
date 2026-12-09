/**
 * @file pricing/page.tsx
 * @description Pricing. The beta is free; the plans shown are launch prices in US
 * dollars, per company with users included (see PRICING_NOTE). Plans and their
 * limits come from src/content/site.ts.
 */

import { Check } from 'lucide-react';
import { API_PLANS, APP_PLANS, PRICING_NOTE, formatPrice, type Faq, type Plan } from '@/content/site';
import { faqPageJsonLd, jsonLdScriptProps } from '@/lib/seo';
import { PATHS } from '@/lib/paths';
import { CtaBand, CtaButtons, FaqList, Section, SectionHeading } from '../_components/marketing';

const PRICING_FAQ: Faq[] = [
  {
    question: 'Do I pay anything during the beta?',
    answer: 'No. Every account is free while Baalvion Trade is in beta. We will tell you before any paid plan starts, beta customers will be offered founding-customer pricing, and nothing is charged without your consent.',
  },
  {
    question: 'Why is the price per company and not per user?',
    answer: 'Because the product works best when your whole team and your customs broker work on the same shipment record. Each plan includes a set number of users, and customs brokers and forwarders you invite join free, so adding people never costs you more.',
  },
  {
    question: 'Which currency and taxes apply?',
    answer: 'Prices are in US dollars and exclude local taxes. Customers in India can pay in rupees and receive a GST invoice in their company’s name.',
  },
  {
    question: 'Is there a monthly option?',
    answer: 'App plans are billed yearly. If yearly billing does not suit your company, contact us and we will find an arrangement. API plans are billed monthly.',
  },
  {
    question: 'Will the free trade-data guides stay free?',
    answer: 'Yes. The country, port, tariff, trade-agreement and authority guides on this site stay free and need no account.',
  },
];

function PlanCard({ plan, highlight }: { plan: Plan; highlight?: boolean }) {
  return (
    <li
      className={
        highlight
          ? 'flex flex-col rounded-2xl border-2 border-primary bg-slate-900/70 p-6'
          : 'flex flex-col rounded-2xl border border-white/10 bg-slate-900/50 p-6'
      }
    >
      <h3 className="text-xl font-bold text-white">{plan.name}</h3>
      <p className="text-sm text-slate-400">{plan.for}</p>
      <p className="mt-5 flex items-baseline gap-1">
        {plan.prefix && <span className="text-sm text-slate-400">{plan.prefix}</span>}
        <span className="text-4xl font-black text-white">{formatPrice(plan)}</span>
        {plan.priceUsd !== null && plan.priceUsd > 0 && <span className="text-sm text-slate-400">/{plan.period}</span>}
      </p>
      <ul className="mt-5 space-y-2.5">
        {plan.includes.map((item) => (
          <li key={item} className="flex gap-2 text-sm text-slate-300">
            <Check className="h-4 w-4 shrink-0 text-primary mt-0.5" aria-hidden /> {item}
          </li>
        ))}
      </ul>
    </li>
  );
}

export default function PricingPage() {
  return (
    <>
      <script {...jsonLdScriptProps(faqPageJsonLd(PRICING_FAQ))} />
      <div className="flex flex-col bg-slate-950 text-slate-100">
        <Section className="pt-24">
          <SectionHeading
            as="h1"
            eyebrow="Pricing"
            title="Free during beta. One price per company at launch."
            lede={PRICING_NOTE}
          />
          <CtaButtons primary={{ label: 'Create a free account', href: PATHS.GET_STARTED }} secondary={{ label: 'Ask about pricing', href: PATHS.CONTACT }} />
        </Section>

        <Section tone="muted">
          <SectionHeading eyebrow="App plans" title="For exporters, importers and their brokers" lede="Launch prices per company per year, users included, excluding local taxes." />
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {APP_PLANS.map((p) => (
              <PlanCard key={p.name} plan={p} highlight={p.name === 'Starter'} />
            ))}
          </ul>
        </Section>

        <Section>
          <SectionHeading
            eyebrow="API plans"
            title="For developers and platforms"
            lede="The API is coming soon. Launch prices per month, excluding local taxes; higher volumes are priced on request."
          />
          <ul className="grid gap-5 sm:grid-cols-3">
            {API_PLANS.map((p) => (
              <PlanCard key={p.name} plan={p} />
            ))}
          </ul>
        </Section>

        <Section tone="muted">
          <SectionHeading eyebrow="Questions" title="Pricing questions" />
          <FaqList faqs={PRICING_FAQ} />
        </Section>

        <CtaBand
          title="Start free today"
          body="Create an account, add a shipment and see whether Baalvion Trade fits how you trade. You pay nothing during the beta."
          primary={{ label: 'Create a free account', href: PATHS.GET_STARTED }}
          secondary={{ label: 'See what is included', href: PATHS.PLATFORM }}
        />
      </div>
    </>
  );
}
