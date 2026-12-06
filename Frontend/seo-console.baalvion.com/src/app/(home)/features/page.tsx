import Link from 'next/link';
import { Final, FeatureRow, Heading, Section } from '@/components/home/sections';
import { meta } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

export const metadata = meta('/features', 'Features', `What ${PRODUCT} checks: technical SEO, content, links, images, crawler access, scheduled audits, team issue lists and an enquiry form for agencies.`);

// Only what works today. A feature is added here when it ships.
const ROWS = [
  { eyebrow: 'Page report', title: 'Every problem on a page, worst first', text: 'Enter an address and read the page the way a search engine does. Each problem comes with how serious it is and what to change.',
    points: ['Problems ordered by seriousness, each with a fix', 'Preview of how the page may look in search results', 'Headings, links and images, with spreadsheet export', 'Server response, security headers and social sharing tags'],
    image: { src: '/home/report.jpg', alt: 'A website report with a score, key figures and the problems found', width: 1572, height: 1185 }, link: ['/check', 'Run the free check'] },
  { eyebrow: 'Who can read your pages', title: 'Search engines and AI assistants, in one table', text: 'See what robots.txt allows for each crawler, and whether the page works without running scripts.',
    points: ['Google and Bing, ChatGPT search, Claude search and Perplexity', 'AI training crawlers listed separately, since blocking them is your choice', 'How much text is visible without running scripts', 'A checklist for how easily a page can be quoted in an answer'],
    image: { src: '/home/crawlers.jpg', alt: 'A table of which search and AI crawlers a site allows', width: 1476, height: 959 }, flip: true, link: ['/help/allow-ai-search', 'Let AI search read your site'] },
  { eyebrow: 'Whole-site audits', title: 'Audit the whole website, then keep auditing', text: 'Crawl your site, find what is broken across pages, and watch the health score change over time.',
    points: ['Crawl of up to 500 pages, by plan', 'Broken internal links, duplicate titles and descriptions, pages nothing links to', 'Repeat audits on a schedule, with a score history', 'Suggestions for links between your own pages'],
    image: { src: '/home/map.jpg', alt: 'A map of a website with clusters of linked pages', width: 1512, height: 896 }, link: ['/how-we-score', 'How the score works'] },
  { eyebrow: 'Action plan', title: 'What to fix first, and proof it worked', text: 'Fixes are ranked, approved by you, and closed by the next audit, with before and after figures.',
    points: ['Ranked by seriousness, pages touched and effort', 'Your approval and status for each fix', 'Fixed issues close themselves when a later audit confirms them', 'What moved afterwards, shown beside the fix'],
    image: { src: '/home/plan.jpg', alt: 'The action plan listing ranked fixes with an approve button', width: 1515, height: 1050 }, flip: true, link: ['/help/fix-and-prove', 'How proving a fix works'] },
  { eyebrow: 'For agencies', title: 'Reports and enquiries under your name', text: 'Put the check on your website, receive the people who use it, and send clients a branded report.',
    points: ['The free check inside your own website, with your name and button colour', 'Enquiries only from people who agreed to be contacted', 'Client reports under your name, to save as PDF or print', 'Client logins that show only the reports you choose, on paid plans'],
    image: { src: '/home/client.jpg', alt: 'A client report with a health score and what to fix next', width: 1140, height: 1140 }, link: ['/help/team-and-clients', 'Teams and clients'] },
] as const;

const MORE = [
  ['Working together', ['One list of issues with owners, notes and status', 'Invite your team with different levels of access', 'Email alerts for new serious problems', 'A monthly summary of each website', 'Every customer’s data kept in its own workspace']],
  ['For your own software', ['Read-only API with keys, on paid plans', 'Spreadsheet export of headings, links and images']],
  ['Free tools', ['See which search and AI crawlers visit you, from your own server log', 'Make local business structured data']],
] as const;

export default function FeaturesPage() {
  return (
    <div>
      <section className="relative overflow-hidden bg-[#07142e] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(37,99,235,0.5),transparent_70%)]" />
        <div className="relative mx-auto max-w-3xl px-5 pb-16 pt-20 text-center">
          <p className="text-[12.5px] font-semibold uppercase tracking-[0.14em] text-[#8fb8ff]">Features</p>
          <h1 className="mt-3 text-balance text-[clamp(34px,5vw,54px)] font-semibold leading-[1.08] tracking-[-0.03em] text-white">Everything from the first check to the proof</h1>
          <p className="mx-auto mt-4 max-w-xl text-[18px] text-white/75">What the product does today. The score is our own measure of the checks we run: it is not a Google score, and no tool can promise a ranking.</p>
          <p className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/check" className="rounded-lg bg-accent px-6 py-3 font-semibold text-white shadow-card hover:bg-deep">Check a page free</Link>
            <Link href="/pricing" className="rounded-lg border border-white/25 px-6 py-3 font-semibold text-white hover:bg-white/10">See plans</Link>
          </p>
        </div>
      </section>

      <Section>
        <div className="divide-y divide-line">{ROWS.map((row) => <FeatureRow key={row.title} row={row as never} />)}</div>
      </Section>

      <Section tone="ground">
        <Heading eyebrow="And more" title="The rest of the toolkit" />
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {MORE.map(([title, items]) => (
            <section key={title} className="rounded-2xl border border-line bg-white p-7">
              <h3 className="text-[19px] font-semibold text-ink">{title}</h3>
              <ul className="mt-4 space-y-2.5 text-[15px] text-body">{items.map((i) => <li key={i} className="flex gap-2"><span aria-hidden="true" className="text-accent">✓</span>{i}</li>)}</ul>
            </section>
          ))}
        </div>
        <p className="mx-auto mt-10 max-w-2xl text-center text-[14.5px] text-muted">Not included yet: keyword search volumes and backlink data, rankings over time, and Google Business Profile tools. We list a feature here only when it works.</p>
      </Section>

      <Section tone="dark"><Final /></Section>
    </div>
  );
}
