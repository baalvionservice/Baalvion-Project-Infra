import Link from 'next/link';
import { CheckForm } from '@/components/checkForm';
import { Crumbs, Heading, Section } from '@/components/home/sections';
import { meta } from '@/lib/site';

export const metadata = meta('/check', 'Free website check', 'Check any web page for search problems, see whether search engines and AI search can read it, and get a list of fixes.');

const POINTS = [
  ['Problems in order', 'The page is checked for things that hold it back in search, worst first.'],
  ['How to fix each one', 'Plain instructions you can follow yourself or hand to whoever looks after the site.'],
  ['Search and AI access', 'See whether robots.txt lets in Google, Bing, ChatGPT search, Claude search and Perplexity.'],
  ['Proof it worked', 'Check the same page again after your changes and see what is now fixed.'],
] as const;

export default function CheckPage() {
  return (
    <div>
      <section className="relative overflow-hidden bg-[#07142e] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(37,99,235,0.5),transparent_70%)]" />
        <div className="relative mx-auto max-w-3xl px-5 pb-20 pt-14 text-center">
          <div className="mb-8"><Crumbs trail={[['Free website check', '/check']]} /></div>
          <p className="text-[12.5px] font-semibold uppercase tracking-[0.14em] text-[#8fb8ff]">Free website check</p>
          <h1 className="mt-3 text-balance text-[clamp(34px,5vw,54px)] font-semibold leading-[1.08] tracking-[-0.03em] text-white">Check any website. Get the fixes.</h1>
          <p className="mx-auto mt-4 max-w-xl text-[18px] text-white/75">Free, and no account needed. Enter a page address.</p>
          <div className="mx-auto mt-9 max-w-2xl"><CheckForm variant="hero" /></div>
          <p className="mt-4 text-[13.5px] text-white/60"><Link href="/how-we-score" className="underline decoration-white/40 underline-offset-4 hover:text-white">See how we score</Link></p>
        </div>
      </section>
      <Section tone="ground">
        <Heading eyebrow="What you get" title="From the first check to the proof" />
        <dl className="mt-12 grid gap-5 sm:grid-cols-2">
          {POINTS.map(([title, text]) => (
            <div key={title} className="rounded-2xl border border-line bg-white p-7"><dt className="text-[18px] font-semibold text-ink">{title}</dt><dd className="mt-2 text-body">{text}</dd></div>
          ))}
        </dl>
        <p className="mx-auto mt-10 max-w-2xl text-center text-muted">Run an agency? This check can sit on your own website under your name, and send you the people who use it. <Link className="link" href="/leads">Sign in to set it up</Link>.</p>
      </Section>
    </div>
  );
}
