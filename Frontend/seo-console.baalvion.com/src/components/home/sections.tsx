import Link from 'next/link';
import type { ReactNode } from 'react';
import { Frame } from './frame';
import { ButtonLink } from '@/components/ui';
import checks from '@/lib/method.json';

export const Section = ({ id, tone = 'white', children }: { id?: string; tone?: 'white' | 'ground' | 'dark'; children: ReactNode }) => (
  <section id={id} className={tone === 'dark' ? 'bg-[#07142e] text-white' : tone === 'ground' ? 'bg-ground' : 'bg-white'}>
    <div className="mx-auto max-w-6xl px-5 py-20">{children}</div>
  </section>
);

export const Heading = ({ eyebrow, title, children, dark }: { eyebrow?: string; title: string; children?: ReactNode; dark?: boolean }) => (
  <header className="mx-auto max-w-2xl text-center">
    {eyebrow && <p className={`text-[12.5px] font-semibold uppercase tracking-[0.14em] ${dark ? 'text-[#8fb8ff]' : 'text-accent'}`}>{eyebrow}</p>}
    <h2 className={`mt-2 text-balance text-[34px] font-semibold leading-[1.15] tracking-[-0.02em] ${dark ? 'text-white' : 'text-ink'}`}>{title}</h2>
    {children && <p className={`mt-3 text-[17px] ${dark ? 'text-white/70' : 'text-muted'}`}>{children}</p>}
  </header>
);

/** What can truthfully be said about us, counted from the product itself. */
export function Proof() {
  const facts = [
    [String(checks.length), 'checks, all published'],
    ['5', 'search and AI crawlers checked: Google, Bing, ChatGPT, Claude, Perplexity'],
    ['0', 'sign-ups needed for the first check'],
    ['1', 'registered company behind it, named on every page'],
  ];
  return (
    <div className="border-b border-line bg-white">
      <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-6 px-5 py-9 lg:grid-cols-4">
        {facts.map(([n, text]) => <div key={text}><dt className="text-[34px] font-semibold leading-none tracking-tight text-ink">{n}</dt><dd className="mt-2 text-[14px] text-muted">{text}</dd></div>)}
      </dl>
    </div>
  );
}

interface Row { eyebrow: string; title: string; text: string; points: string[]; image: { src: string; alt: string; width: number; height: number }; flip?: boolean; link?: [string, string] }

export function FeatureRow({ row }: { row: Row }) {
  return (
    <div className="grid items-center gap-10 py-10 lg:grid-cols-2 lg:gap-16">
      <div className={row.flip ? 'lg:order-2' : ''}>
        <p className="text-[12.5px] font-semibold uppercase tracking-[0.14em] text-accent">{row.eyebrow}</p>
        <h3 className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.015em] text-ink">{row.title}</h3>
        <p className="mt-3 text-[16.5px] text-body">{row.text}</p>
        <ul className="mt-5 space-y-2.5">
          {row.points.map((p) => (
            <li key={p} className="flex gap-3"><svg aria-hidden="true" viewBox="0 0 20 20" className="mt-1 h-4 w-4 shrink-0 fill-accent"><path d="M8.2 14.2 4.5 10.5l1.4-1.4 2.3 2.3 5.9-5.9 1.4 1.4z" /></svg><span>{p}</span></li>
          ))}
        </ul>
        {row.link && <p className="mt-6"><Link href={row.link[0]} className="link">{row.link[1]} →</Link></p>}
      </div>
      <div className={row.flip ? 'lg:order-1' : ''}><Frame {...row.image} /></div>
    </div>
  );
}

const STEPS = [
  ['1', 'Check', 'Enter a page. Within a minute you get problems, worst first, with how to fix each.'],
  ['2', 'Fix', 'Approve fixes in a ranked plan. Your team or developer makes the change.'],
  ['3', 'Prove', 'The next audit confirms what is fixed and shows what moved afterwards.'],
];
export function Loop() {
  return (
    <ol className="mt-12 grid gap-5 md:grid-cols-3">
      {STEPS.map(([n, title, text]) => (
        <li key={n} className="relative rounded-2xl border border-white/10 bg-white/[0.04] p-7">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-accent text-[15px] font-semibold text-white">{n}</span>
          <h3 className="mt-4 text-[21px] font-semibold text-white">{title}</h3>
          <p className="mt-2 text-white/70">{text}</p>
        </li>
      ))}
    </ol>
  );
}

export function Audiences() {
  const cards = [
    ['For business owners', 'See what is wrong with your website in plain words, fix it in order, and know it worked. No SEO training needed.', [['Free check, no account', '/check'], ['How the score works', '/how-we-score']]],
    ['For agencies', 'Put the check on your own website under your name, collect the people who use it, and send clients branded reports.', [['See the plans', '/pricing'], ['Set it up: help guide', '/help/check-form-for-your-site']]],
  ] as const;
  return (
    <div className="mt-12 grid gap-6 md:grid-cols-2">
      {cards.map(([title, text, links]) => (
        <div key={title} className="rounded-2xl border border-line bg-white p-8 shadow-card">
          <h3 className="text-[24px] font-semibold text-ink">{title}</h3>
          <p className="mt-3 text-[16.5px] text-body">{text}</p>
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2">{links.map(([label, href]) => <Link key={href} href={href} className="link">{label} →</Link>)}</p>
        </div>
      ))}
    </div>
  );
}

const TOOLS = [
  ['/check', 'Free website check', 'Problems, fixes and crawler access for any page.'],
  ['/tools/ai-crawlers', 'AI crawler visits', 'Read your server log, in your browser, to see who visits.'],
  ['/tools/local-business-schema', 'Local business code', 'Structured data for a shop, clinic or office.'],
  ['/how-we-score', 'How we score', 'Every check and what it costs a page.'],
] as const;
export function Tools() {
  return (
    <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {TOOLS.map(([href, title, text]) => (
        <Link key={href} href={href} className="group rounded-2xl border border-line bg-white p-6 transition-shadow hover:shadow-card">
          <h3 className="text-[17px] font-semibold text-ink group-hover:text-deep">{title}</h3><p className="mt-1.5 text-muted">{text}</p><p className="mt-4 text-accent">Open →</p>
        </Link>
      ))}
    </div>
  );
}

const FAQ: [string, string][] = [
  ['Is the free check really free?', 'Yes. You do not need an account. It reads one page and the site’s robots.txt file, and you can check ten times a day.'],
  ['Will this make my website rank higher?', 'Nobody can promise that, and we do not. We find problems, show how to fix them, and later show what changed. Search engines decide the rest.'],
  ['What do you read on my website?', 'The free check reads one page and robots.txt. A whole-site audit reads up to the number of pages your plan allows, and only for websites you have shown are yours with a DNS record.'],
  ['How is the score worked out?', 'Each page starts at 100 and loses points for each problem. Every check and its cost is published, and the score is ours, not Google’s.'],
  ['Does it help with AI search such as ChatGPT?', 'It shows whether your robots.txt lets the main search and AI-search crawlers in, and whether a page gives short, clear answers. It does not yet track whether assistants mention you.'],
  ['Can an agency use it with clients?', 'Yes. Agencies can show the check on their own website, receive enquiries from people who agree to be contacted, send reports under their own name, and give clients a login for chosen websites.'],
  ['Do plans renew automatically?', 'No. You pay in advance for a month or a year. A week before it ends you get a reminder, and nothing is deleted if you stop.'],
];
export function Faq({ items = FAQ }: { items?: readonly (readonly [string, string])[] }) {
  return (
    <div className="mx-auto mt-10 max-w-3xl divide-y divide-line rounded-2xl border border-line bg-white">
      {items.map(([q, a]) => (
        <details key={q} className="group px-6 py-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold text-ink">{q}<span aria-hidden="true" className="text-[22px] leading-none text-accent group-open:rotate-45">+</span></summary>
          <p className="mt-3 text-body">{a}</p>
        </details>
      ))}
    </div>
  );
}
export const FAQ_ITEMS = FAQ;

export function Final() {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <h2 className="text-[38px] font-semibold leading-[1.1] tracking-[-0.02em] text-white">See what is holding your website back.</h2>
      <p className="mt-4 text-[18px] text-white/75">One page, one minute, no account.</p>
      <p className="mt-8 flex flex-wrap justify-center gap-3"><ButtonLink href="/check">Run the free check</ButtonLink><Link href="/pricing" className="inline-flex min-h-11 items-center rounded-md border border-white/25 px-6 font-semibold text-white hover:bg-white/10">See plans</Link></p>
    </div>
  );
}

/** The dark page head shared by the inner public pages. */
export type Trail = readonly (readonly [label: string, href: string])[];

/** Visible breadcrumbs plus the same trail as structured data. The last item is the current page. */
export function Crumbs({ trail, dark = true }: { trail: Trail; dark?: boolean }) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://seo.baalvion.com';
  const all: Trail = [['Home', '/'], ...trail];
  const data = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: all.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${site}${href === '/' ? '' : href}` })) };
  return (
    <nav aria-label="Breadcrumb" className={`text-[13.5px] ${dark ? 'text-white/65' : 'text-muted'}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
      <ol className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        {all.map(([name, href], i) => (
          <li key={href} className="flex items-center gap-2">
            {i < all.length - 1 ? <Link href={href} className="hover:underline">{name}</Link> : <span aria-current="page" className={dark ? 'text-white' : 'text-ink'}>{name}</span>}
            {i < all.length - 1 && <span aria-hidden="true">/</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHero({ eyebrow, title, children, trail, actions }: { eyebrow: string; title: string; children?: ReactNode; trail?: Trail; actions?: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-[#07142e] text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(37,99,235,0.5),transparent_70%)]" />
      <div className="relative mx-auto max-w-3xl px-5 pb-16 pt-14 text-center">
        {trail && <div className="mb-8"><Crumbs trail={trail} /></div>}
        <p className="text-[12.5px] font-semibold uppercase tracking-[0.14em] text-[#8fb8ff]">{eyebrow}</p>
        <h1 className="mt-3 text-balance text-[clamp(34px,5vw,54px)] font-semibold leading-[1.08] tracking-[-0.03em] text-white">{title}</h1>
        {children && <p className="mx-auto mt-4 max-w-xl text-[18px] text-white/75">{children}</p>}
        {actions && <p className="mt-8 flex flex-wrap justify-center gap-3">{actions}</p>}
      </div>
    </section>
  );
}
