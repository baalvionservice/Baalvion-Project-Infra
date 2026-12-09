import { CIN, ENTITY_TYPE, formatAddress, INCORPORATED_ON, LEGAL_ENTITY_NAME, OPERATING_ADDRESS, REGISTERED_ADDRESS } from '@baalvion/company';
import Link from 'next/link';
import { Final, Heading, PageHero, Section } from '@/components/home/sections';
import { meta } from '@/lib/site';
import { date, PRODUCT } from '@/lib/text';

export const metadata = meta('/about', 'About', `${PRODUCT} is made by ${LEGAL_ENTITY_NAME}, a registered company. Read how we work, how we score, and who stands behind the product.`);

const PRINCIPLES = [
  ['We publish how we score', 'Every check and what it costs a page is listed. The score is our own measure, not a Google score.'],
  ['We promise no rankings', 'No tool can. We show what is wrong, what to fix first and whether the fix landed.'],
  ['We name the company', 'The registered company behind the product, with its number and addresses, is on this page and in every footer.'],
  ['We show real screens', 'The screenshots on this site are our own product run on our own websites.'],
];

export default function AboutPage() {
  const rows = [['Company', LEGAL_ENTITY_NAME], ['Type', ENTITY_TYPE], ['Company number (CIN)', CIN], ['Incorporated', date(INCORPORATED_ON)], ['Registered office', formatAddress(REGISTERED_ADDRESS)], ['Operating address', formatAddress(OPERATING_ADDRESS)]];
  return (
    <div>
      <PageHero trail={[['About', '/about']]} eyebrow="About" title={`Made by the team that runs its own websites`}>{PRODUCT} began as the tool we use to look after our own sites. It is in beta, and we say so.</PageHero>

      <Section>
        <Heading eyebrow="How we work" title="Four promises that cost us nothing to keep" />
        <ul className="mt-12 grid gap-5 sm:grid-cols-2">
          {PRINCIPLES.map(([title, text]) => (
            <li key={title} className="rounded-2xl border border-line bg-white p-7 shadow-card">
              <p className="text-[18px] font-semibold text-ink">{title}</p>
              <p className="mt-2 text-[15.5px] text-body">{text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-center"><Link href="/how-we-score" className="link">See every check we run →</Link></p>
      </Section>

      <Section tone="ground">
        <Heading eyebrow="The company" title="Who stands behind it" />
        <dl className="mx-auto mt-10 max-w-3xl divide-y divide-line rounded-2xl border border-line bg-white">
          {rows.map(([label, value]) => <div key={label} className="grid gap-1 px-6 py-4 sm:grid-cols-[200px_1fr]"><dt className="text-muted">{label}</dt><dd className="text-ink">{value}</dd></div>)}
        </dl>
      </Section>

      <Section tone="dark"><Final /></Section>
    </div>
  );
}
