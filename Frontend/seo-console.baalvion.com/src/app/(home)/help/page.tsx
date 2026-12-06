import Link from 'next/link';
import { Final, PageHero, Section } from '@/components/home/sections';
import { GUIDES } from '@/lib/guides';
import { meta } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

export const metadata = meta('/help', 'Help', `Guides for using ${PRODUCT}: running a check, confirming a website, fixing problems, inviting a team and paying.`);

export default function HelpPage() {
  return (
    <div>
      <PageHero trail={[['Help', '/help']]} eyebrow="Help" title="Short guides, in the order most people need them">Each guide describes what the product does today.</PageHero>
      <Section tone="ground">
        <ol className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-2">
          {GUIDES.map((g, i) => (
            <li key={g.slug}>
              <Link href={`/help/${g.slug}`} className="group flex h-full gap-4 rounded-2xl border border-line bg-white p-6 transition-shadow hover:shadow-card">
                <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-soft text-[14px] font-semibold text-deep">{i + 1}</span>
                <span><span className="block text-[17px] font-semibold text-ink group-hover:text-deep">{g.title}</span><span className="mt-1.5 block text-muted">{g.summary}</span></span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-center text-muted">Not answered here? <Link href="/contact" className="link">Contact support</Link>.</p>
      </Section>
      <Section tone="dark"><Final /></Section>
    </div>
  );
}
