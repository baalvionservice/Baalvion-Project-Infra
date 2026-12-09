/**
 * @file src/app/(public)/page.tsx
 * @description Home page. Answers, in order, the questions a first-time visitor
 * (or an AI assistant summarising the site) has: what is this, who is it for,
 * what problem does it solve, how does it work, what can I use today, what does
 * it cost and how do I start. All copy comes from src/content/site.ts.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { FileCheck2, Globe2, Hash, ShieldCheck, Users } from 'lucide-react';
import { pageMetadata, softwareApplicationJsonLd, faqPageJsonLd, jsonLdScriptProps } from '@/lib/seo';
import { PATHS } from '@/lib/paths';
import { AUDIENCES, FAQ, FEATURES, HOW_IT_WORKS, ONE_LINER, STAGE, SUMMARY } from '@/content/site';
import {
  AudienceCards,
  CtaBand,
  CtaButtons,
  FaqList,
  FeatureGrid,
  Section,
  SectionHeading,
  Steps,
} from './_components/marketing';
import { BrowserFrame, PeekBadge, PeekRow } from './_components/peek';

export const metadata: Metadata = pageMetadata({
  title: 'Trade compliance and paperwork for any trade route',
  description:
    'For exporters, importers and customs brokers in any country: find the right HS code, screen buyers and suppliers against OFAC, UN and EU sanctions lists and keep every trade document with its shipment. Free during beta.',
  path: '/',
  keywords: [
    'trade compliance software',
    'export compliance software',
    'import compliance software',
    'HS code finder',
    'HS code lookup',
    'sanctions screening for SMEs',
    'export documentation software',
    'customs broker software',
    'freight forwarder software',
    'Baalvion Trade',
  ],
});

/** The questions shown (and marked up) on the home page; the full list lives on /faq. */
const HOME_FAQ = FAQ.slice(0, 6);

const PROBLEMS = [
  {
    icon: Hash,
    title: 'The wrong HS code',
    body: 'A wrong code can mean overpaid or underpaid duty, a lost trade-agreement saving or export incentive, or cargo held for inspection.',
  },
  {
    icon: ShieldCheck,
    title: 'An unchecked counterparty',
    body: 'Trading with a sanctioned buyer or supplier can freeze payments and put your bank relationship at risk. Most small businesses never check.',
  },
  {
    icon: FileCheck2,
    title: 'Documents in ten places',
    body: 'Invoices, packing lists and certificates live in email, chat and spreadsheets, and your customs broker keeps asking for them again.',
  },
];

const FREE_TOOLS = [
  { label: 'Country guides', href: PATHS.COUNTRIES, body: 'Currency, customs authorities, ports and trade agreements for 110 countries.' },
  { label: 'Ports and entry points', href: PATHS.PORTS, body: '388 seaports, airports and land borders.' },
  { label: 'Tariffs', href: PATHS.TARIFFS, body: 'Tariff explorer and import duty calculator.' },
  { label: 'Trade agreements', href: PATHS.FTA, body: 'Which free trade agreements cover your route.' },
  { label: 'Customs authorities', href: PATHS.AUTHORITIES, body: 'Who regulates trade in each country.' },
  { label: 'Compare countries', href: PATHS.COMPARE, body: 'Compare up to four markets side by side.' },
];

function ShipmentPeek() {
  return (
    <BrowserFrame label="Illustrative example">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <p className="text-xs text-slate-400">Shipment to Dubai, UAE</p>
          <p className="text-base font-bold text-white">Cotton bed linen · 2,400 sets</p>
        </div>
        <PeekBadge tone="sky">Ready for broker</PeekBadge>
      </div>
      <div className="space-y-2">
        <PeekRow icon={Hash} label="HS code 6302 confirmed" value="Checked" valueClass="text-emerald-400 text-xs" />
        <PeekRow icon={ShieldCheck} label="Buyer screened: OFAC, UN, EU" value="No match" valueClass="text-emerald-400 text-xs" />
        <PeekRow icon={FileCheck2} label="Documents attached" value="5 of 6" valueClass="text-amber-400 text-xs" />
        <PeekRow icon={Users} label="Customs broker" value="Invited" valueClass="text-slate-200 text-xs" />
      </div>
    </BrowserFrame>
  );
}

export default function HomePage() {
  return (
    <>
      <script {...jsonLdScriptProps(softwareApplicationJsonLd())} />
      <script {...jsonLdScriptProps(faqPageJsonLd(HOME_FAQ))} />
      <div className="flex flex-col bg-slate-950 text-slate-100">
        {/* HERO */}
        <section className="relative overflow-hidden px-4 md:px-10 pt-20 pb-24 md:pt-28 border-b border-white/5">
          <div className="aurora-bg"><span /><span /><span /></div>
          <div className="relative z-10 max-w-6xl mx-auto grid lg:grid-cols-12 gap-14 items-center">
            <div className="lg:col-span-7 space-y-7">
              <p className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-semibold text-primary">
                For exporters, importers and customs brokers worldwide · {STAGE.label}
              </p>
              <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-[1.05] text-white">
                Get your trade paperwork and compliance right before the cargo moves.
              </h1>
              <p className="text-lg md:text-xl text-slate-300 leading-relaxed max-w-2xl">{ONE_LINER}</p>
              <CtaButtons
                primary={{ label: 'Create a free account', href: PATHS.GET_STARTED }}
                secondary={{ label: 'See how it works', href: '#how-it-works' }}
              />
              <p className="text-sm text-slate-400">Free during beta. No card needed.</p>
            </div>
            <div className="lg:col-span-5">
              <ShipmentPeek />
            </div>
          </div>
        </section>

        {/* WHAT IS IT */}
        <Section>
          <SectionHeading eyebrow="What is Baalvion Trade?" title="One shared workspace for every export shipment" lede={SUMMARY} />
        </Section>

        {/* PROBLEMS */}
        <Section tone="muted">
          <SectionHeading
            eyebrow="The problem"
            title="Small mistakes on a shipment are expensive"
            lede="Most shipment problems are not caused by the ship or the buyer. They start with a code, a check or a document that was missed before anyone filed anything."
          />
          <ul className="grid gap-5 md:grid-cols-3">
            {PROBLEMS.map((p) => (
              <li key={p.title} className="rounded-2xl border border-white/10 bg-slate-950 p-6 space-y-3">
                <p.icon className="h-6 w-6 text-primary" aria-hidden />
                <h3 className="text-lg font-bold text-white">{p.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{p.body}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* HOW IT WORKS */}
        <Section id="how-it-works">
          <SectionHeading
            eyebrow="How it works"
            title="Four steps for every shipment"
            lede="You and your customs broker work on the same shipment record, so everyone sees the same codes, checks and documents."
          />
          <Steps steps={HOW_IT_WORKS} />
        </Section>

        {/* FEATURES */}
        <Section tone="muted">
          <SectionHeading
            eyebrow="What you can use"
            title="What works today, and what is coming"
            lede={`${STAGE.description} Each feature below is labelled so you know exactly what you get.`}
          />
          <FeatureGrid features={FEATURES} />
          <div className="mt-8">
            <Link href={PATHS.PLATFORM} className="text-sm font-semibold text-primary hover:underline">
              Read the full product overview →
            </Link>
          </div>
        </Section>

        {/* AUDIENCES */}
        <Section>
          <SectionHeading eyebrow="Who it is for" title="Built for the people who move goods across borders" />
          <AudienceCards audiences={AUDIENCES} />
        </Section>

        {/* FREE TOOLS */}
        <Section tone="muted">
          <SectionHeading
            eyebrow="Free, no account needed"
            title="Trade-data guides anyone can use"
            lede="Research a market before you quote. These public guides are compiled from published official sources and are free for everyone."
          />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FREE_TOOLS.map((t) => (
              <li key={t.href}>
                <Link
                  href={t.href}
                  className="flex h-full flex-col gap-2 rounded-2xl border border-white/10 bg-slate-950 p-5 transition-colors hover:border-primary/50"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-white">
                    <Globe2 className="h-4 w-4 text-primary" aria-hidden /> {t.label}
                  </span>
                  <span className="text-sm text-slate-400">{t.body}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        {/* FAQ */}
        <Section>
          <SectionHeading eyebrow="Questions" title="Frequently asked questions" />
          <FaqList faqs={HOME_FAQ} />
          <div className="mt-6">
            <Link href="/faq" className="text-sm font-semibold text-primary hover:underline">
              See all questions →
            </Link>
          </div>
        </Section>

        <CtaBand
          title="Start with your next shipment"
          body="Create a free account, add one shipment and invite your customs broker. Everything is free while we are in beta."
          primary={{ label: 'Create a free account', href: PATHS.GET_STARTED }}
          secondary={{ label: 'Talk to us', href: PATHS.CONTACT }}
        />
      </div>
    </>
  );
}
