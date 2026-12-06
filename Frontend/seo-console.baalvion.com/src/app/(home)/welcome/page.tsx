import { BRAND_NAME, LEGAL_ENTITY_NAME } from '@baalvion/company';
import Link from 'next/link';
import { CheckForm } from '@/components/checkForm';
import { Frame } from '@/components/home/frame';
import { Audiences, Faq, FAQ_ITEMS, FeatureRow, Final, Heading, Loop, Proof, Section, Tools } from '@/components/home/sections';
import { publicData } from '@/lib/publicApi';
import { meta, SITE_URL } from '@/lib/site';
import { number, PRODUCT } from '@/lib/text';
import type { Billing } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata = meta('/welcome', `${PRODUCT}: website checks, fixes and proof they worked`, 'Check any web page for search problems, see whether search engines and AI search can read it, get a ranked list of fixes, and confirm they worked. Free single-page check. Plans for businesses and agencies.');

const ROWS = [
  { eyebrow: 'The report', title: 'Every problem on the page, worst first, with the fix', text: 'Paste an address and get a full read of the page: what is wrong, how serious it is, and what to change. Everything is shown, so you can see why.',
    points: ['Problems ordered by seriousness, each with an instruction', 'Preview of how the page may look in search results', 'Headings, links, images, speed signals and social tags'], image: { src: '/home/report.jpg', alt: 'A website report showing a score, key figures and a list of problems with fixes', width: 1572, height: 1185 }, link: ['/check', 'Try it on your page'] },
  { eyebrow: 'The action plan', title: 'Know what to fix first, then check that it worked', text: 'Fixes are ranked by how serious they are, how many pages they touch and how much work they take. Approve one, make the change, and the next audit confirms it.',
    points: ['A ranked plan instead of hundreds of warnings', 'Approval and status for each fix, for the whole team', 'Before and after figures once a fix is confirmed'], image: { src: '/home/plan.jpg', alt: 'The action plan listing ranked fixes with an approve button', width: 1515, height: 1050 }, flip: true, link: ['/help/fix-and-prove', 'How proving a fix works'] },
  { eyebrow: 'The site map', title: 'See how your pages connect', text: 'Each audit draws your website as a map: pages, the links between them, and the topic groups they form. Spot pages nobody links to and clusters that barely link to each other.',
    points: ['Topic groups found from how your pages link', 'Pages that few others link to, listed for you', 'Suggested links between pages that mention each other'], image: { src: '/home/map.jpg', alt: 'A map of a website with coloured clusters of linked pages', width: 1512, height: 896 } },
  { eyebrow: 'Search and AI search', title: 'Can search engines and AI assistants read you?', text: 'See in one table whether robots.txt lets in Google, Bing, ChatGPT search, Claude search and Perplexity, and whether your page gives short, clear answers worth quoting.',
    points: ['Training crawlers shown separately, because blocking them is your choice', 'A nine-point checklist for answer-ready pages', 'A free tool to read your server log and see who really visits'], image: { src: '/home/crawlers.jpg', alt: 'A table showing which search and AI crawlers a website allows', width: 1476, height: 959 }, flip: true, link: ['/help/allow-ai-search', 'Let AI search read your site'] },
  { eyebrow: 'For agencies', title: 'Reports and enquiries under your own name', text: 'Show the free check on your website and receive the people who use it. Send clients a branded report, or give them a login limited to the websites you choose.',
    points: ['Your name and colour on the check form and the PDF report', 'Enquiries only from people who agreed to be contacted', 'Client logins that show reports and nothing else'], image: { src: '/home/client.jpg', alt: 'A client report with a health score and what to fix next', width: 1140, height: 1140 }, link: ['/help/team-and-clients', 'Teams and clients'] },
] as const;

export default async function WelcomePage() {
  const plans = await publicData<Billing['plans']>('/plans').catch(() => null);
  const data = {
    '@context': 'https://schema.org', '@graph': [
      { '@type': 'Organization', name: LEGAL_ENTITY_NAME, brand: BRAND_NAME, url: SITE_URL },
      { '@type': 'WebSite', name: PRODUCT, url: SITE_URL },
      { '@type': 'FAQPage', mainEntity: FAQ_ITEMS.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
  };

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
      <section className="relative overflow-hidden bg-[#07142e] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(37,99,235,0.5),transparent_70%),radial-gradient(40%_40%_at_90%_30%,rgba(56,189,248,0.2),transparent_70%)]" />
        <div className="relative mx-auto max-w-6xl px-5 pb-0 pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-block rounded-full border border-white/15 bg-white/5 px-4 py-1 text-[13px] text-white/80">Free check · no sign-up · reads one page</p>
            <h1 className="mt-6 text-balance text-[clamp(38px,6vw,64px)] font-semibold leading-[1.05] tracking-[-0.03em] text-white">Find what holds your website back. Fix it. Prove it worked.</h1>
            <p className="mx-auto mt-5 max-w-2xl text-[19px] text-white/75">{PRODUCT} checks your pages, ranks the fixes, shows whether search engines and AI search can read you, and confirms when a fix has landed.</p>
            <div className="mx-auto mt-9 max-w-2xl"><CheckForm variant="hero" /></div>
            <p className="mt-4 text-[13.5px] text-white/60">No promises about rankings, and our score is published. <Link href="/how-we-score" className="underline decoration-white/40 underline-offset-4 hover:text-white">See exactly how it works</Link>.</p>
          </div>
          <div className="relative mx-auto mt-14 max-w-5xl translate-y-10">
            <Frame src="/home/report.jpg" alt="A website report showing a score of 88, key figures and the problems found, with fixes" width={1572} height={1185} priority address="seo.baalvion.com/report" />
          </div>
        </div>
      </section>

      <div className="pt-10"><Proof /></div>

      <Section tone="ground">
        <Heading eyebrow="What you get" title="Everything from the first check to the proof">Real screens from the product, run on our own websites.</Heading>
        <div className="mt-6 divide-y divide-line">{ROWS.map((row) => <FeatureRow key={row.title} row={row as never} />)}</div>
      </Section>

      <Section tone="dark">
        <Heading dark eyebrow="How it works" title="From problem to proof in three steps">The same loop for a business owner and for an agency with fifty clients.</Heading>
        <Loop />
      </Section>

      <Section><Heading eyebrow="Who it is for" title="Made for owners and for agencies" /><Audiences /></Section>

      <Section tone="ground"><Heading eyebrow="Free tools" title="Useful before you pay anything">No account. They run on your page or in your browser.</Heading><Tools /></Section>

      <Section>
        <Heading eyebrow="Pricing" title="Simple prices, paid in advance">Prices in US dollars. Nothing renews by itself.</Heading>
        {plans && (
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((p) => (
              <div key={p.key} className="flex flex-col rounded-2xl border border-line bg-white p-6">
                <h3 className="text-[18px] font-semibold text-ink">{p.label}</h3>
                <p className="mt-2 text-[34px] font-semibold tracking-tight text-ink">{p.prices ? `$${number(p.prices.month / 100)}` : '$0'}<span className="text-[14px] font-normal text-muted"> / month</span></p>
                <p className="mt-2 text-muted">{p.sites} website{p.sites === 1 ? '' : 's'} · {number(p.pages)} pages per audit</p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-8 text-center"><Link href="/pricing" className="link">Compare plans in full →</Link></p>
      </Section>

      <Section tone="ground"><Heading eyebrow="Questions" title="Straight answers" /><Faq /></Section>

      <Section tone="dark"><Final /></Section>
    </div>
  );
}
