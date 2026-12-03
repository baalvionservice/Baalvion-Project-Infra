/**
 * @file pricing/page.tsx
 * @description Pricing in rupees. The beta is free; the plans shown are the
 * prices we plan to charge after launch, labelled as such (see PRICING_NOTE).
 * Plans and their limits come from src/content/site.ts.
 */

import { Check } from 'lucide-react';
import { API_PLANS, APP_PLANS, PRICING_NOTE, formatInr, type Faq, type Plan } from '@/content/site';
import { faqPageJsonLd, jsonLdScriptProps } from '@/lib/seo';
import { PATHS } from '@/lib/paths';
import { CtaBand, CtaButtons, FaqList, Section, SectionHeading } from '../_components/marketing';

const PRICING_FAQ: Faq[] = [
  {
    question: 'Do I pay anything during the beta?',
    answer: 'No. Every account is free while Baalvion Trade is in beta. We will tell you before any paid plan starts, and nothing is charged without your consent.',
  },
  {
    question: 'Are these prices final?',
    answer: 'No. They are the prices we plan to charge after launch in early 2027 and may change based on what we learn in the beta. All prices are per month and exclude 18% GST.',
  },
  {
    question: 'Will I get a GST invoice?',
    answer: 'Yes. Paid plans will be billed in rupees through Razorpay with a GST invoice in your company’s name.',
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
        <span className="text-4xl font-black text-white">{formatInr(plan.priceInr)}</span>
        {plan.priceInr !== null && <span className="text-sm text-slate-400">/month</span>}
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
            title="Free during beta. Simple rupee plans after launch."
            lede={PRICING_NOTE}
          />
          <CtaButtons primary={{ label: 'Create a free account', href: PATHS.GET_STARTED }} secondary={{ label: 'Ask about pricing', href: PATHS.CONTACT }} />
        </Section>

        <Section tone="muted">
          <SectionHeading eyebrow="App plans" title="For exporters and customs brokers" lede="Planned monthly prices, excluding GST." />
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {APP_PLANS.map((p) => (
              <PlanCard key={p.name} plan={p} highlight={p.name === 'Exporter'} />
            ))}
          </ul>
        </Section>

        <Section>
          <SectionHeading
            eyebrow="API plans"
            title="For developers and platforms"
            lede="The API is coming soon. Planned monthly prices, excluding GST; the rate for calls above your plan will be set during the beta."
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
          body="Create an account, add a shipment and see whether Baalvion Trade fits how you export. You pay nothing during the beta."
          primary={{ label: 'Create a free account', href: PATHS.GET_STARTED }}
          secondary={{ label: 'See what is included', href: PATHS.PLATFORM }}
        />
      </div>
    </>
  );
}
