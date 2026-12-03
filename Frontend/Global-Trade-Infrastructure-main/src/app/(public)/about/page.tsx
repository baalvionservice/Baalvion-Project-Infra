/**
 * @file about/page.tsx
 * @description Who builds Baalvion Trade, why, what we hold ourselves to, and
 * where the product is going. Company facts come from @baalvion/company (the
 * incorporation record), never from marketing copy.
 */

import { CIN, INCORPORATED_ON, LEGAL_ENTITY_NAME, OPERATING_ADDRESS, formatAddress } from '@baalvion/company';
import { COMPANY, PRODUCT_NAME, SUMMARY } from '@/content/site';
import { PATHS } from '@/lib/paths';
import { CtaBand, Section, SectionHeading } from '../_components/marketing';

const PRINCIPLES = [
  {
    title: 'Say what is real',
    body: 'Every feature on this site is labelled available or coming soon. We would rather under-promise than have you plan a shipment around something that does not exist yet.',
  },
  {
    title: 'Built for the people doing the work',
    body: 'We design for the trade manager and the customs broker filing at 11 pm, not for a slide deck. If a screen needs a training session, we have not finished it.',
  },
  {
    title: 'Your data is yours',
    body: 'Each company’s records are kept separate, every important action is logged, and we do not sell or rent customer data.',
  },
  {
    title: 'Official sources, shown openly',
    body: 'Sanctions lists and trade data come from the publishing authorities, and we show where a result came from so you can check it.',
  },
];

const ROADMAP = [
  { when: 'Now (beta)', what: 'HS code search and classification, OFAC, UN and EU party screening, the shipment workspace with document storage, and free trade-data guides.' },
  { when: 'Before full launch, early 2027', what: 'One-search trade answers, duty and landed-cost estimates, document generation and e-sign, live container tracking, alerts, company verification, a multi-client workspace for brokers and the public API.' },
  { when: 'After launch', what: 'Trade finance with lending partners and country packs with local rules and incentives for more countries, starting from India, where the company is based.' },
];

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export default function AboutPage() {
  return (
    <div className="flex flex-col bg-slate-950 text-slate-100">
      <Section className="pt-24">
        <SectionHeading
          as="h1"
          eyebrow="About us"
          title={`Why we are building ${PRODUCT_NAME}`}
          lede="Millions of small and mid-sized businesses buy and sell across borders. What slows them down is rarely the product. It is codes, checks and paperwork spread across government websites, people and inboxes. We are building the tool we wish every trader and their customs broker already had: the whole trade desk at their fingertips."
        />
        <p className="max-w-3xl text-slate-300 leading-relaxed">{SUMMARY}</p>
      </Section>

      <Section tone="muted">
        <SectionHeading eyebrow="What we hold ourselves to" title="Our principles" />
        <ul className="grid gap-5 md:grid-cols-2">
          {PRINCIPLES.map((p) => (
            <li key={p.title} className="rounded-2xl border border-white/10 bg-slate-950 p-6 space-y-2">
              <h3 className="text-lg font-bold text-white">{p.title}</h3>
              <p className="text-sm text-slate-300 leading-relaxed">{p.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <SectionHeading eyebrow="Where we are going" title="Roadmap" />
        <ol className="space-y-5 max-w-3xl">
          {ROADMAP.map((r) => (
            <li key={r.when} className="rounded-2xl border border-white/10 bg-slate-900/50 p-6">
              <h3 className="font-bold text-white">{r.when}</h3>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">{r.what}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section tone="muted">
        <SectionHeading eyebrow="The company" title="Who runs Baalvion Trade" />
        <dl className="grid gap-5 sm:grid-cols-2 max-w-4xl text-sm">
          <div><dt className="text-slate-400">Operated by</dt><dd className="mt-1 text-white">{LEGAL_ENTITY_NAME}</dd></div>
          <div><dt className="text-slate-400">Incorporated</dt><dd className="mt-1 text-white">{formatDate(INCORPORATED_ON)}, India</dd></div>
          <div><dt className="text-slate-400">Corporate Identification Number (CIN)</dt><dd className="mt-1 text-white">{CIN}</dd></div>
          <div><dt className="text-slate-400">Office</dt><dd className="mt-1 text-white">{formatAddress(OPERATING_ADDRESS)}</dd></div>
          <div><dt className="text-slate-400">Email</dt><dd className="mt-1"><a className="text-primary hover:underline" href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></dd></div>
        </dl>
      </Section>

      <CtaBand
        title="Help us build it"
        body="Our first exporters and customs brokers shape what we build next. Create a free account or tell us what slows your exports down."
        primary={{ label: 'Create a free account', href: PATHS.GET_STARTED }}
        secondary={{ label: 'Contact us', href: PATHS.CONTACT }}
      />
    </div>
  );
}
