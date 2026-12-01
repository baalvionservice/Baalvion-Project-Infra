import Link from 'next/link';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { columns, Faqs, wrap } from '@/components/media/Enterprise';
import { Partnerships } from '@/components/media/Partnerships';
import { Photo } from '@/components/media/Photo';
import { ProductShot } from '@/components/media/ProductShot';
import { TrustBand } from '@/components/media/TrustBand';
import { NetworkFigures } from '@/components/media/Sections';
import { ARTICLES } from '@/lib/media/articles';
import { NICHES, SERVICES } from '@/lib/media/content';
import { PHOTOS } from '@/lib/media/photos';
import { inSentence, labelOf, SOLUTIONS } from '@/lib/media/solutions';
import { FAQS, JOINING_STEPS, MONEY_RULES } from '@/lib/media/story';

const heroWall = [PHOTOS.creatorMic, PHOTOS.crew, PHOTOS.creatorCamera, PHOTOS.videographer, PHOTOS.cityPhotographer, PHOTOS.microphone];

const audiences = [
  { title: 'Creators', text: 'Management, rights protection, brand work and statements you can check, while the channel stays yours.', href: '/membership', action: 'Apply to join', picture: PHOTOS.creatorDesk },
  { title: 'Brands', text: 'Creator campaigns from a reviewed brief to approved, clearly disclosed work.', href: '/brands', action: 'Plan a campaign', picture: PHOTOS.workshop },
  { title: 'Rights holders', text: 'Rights management and copyright enforcement for video and music catalogs.', href: '/business', action: 'Catalog services', picture: PHOTOS.archive },
];

const platform = [
  { shot: 'earnings' as const, title: 'Itemised revenue reporting', text: 'Gross, commission, net and payment status on every line, with a spreadsheet download.' },
  { shot: 'campaigns' as const, title: 'Campaigns on record', text: 'Briefs, invitations, deliverables, approvals and messages in one place for both sides.' },
  { shot: 'channels' as const, title: 'Verified channel ownership', text: 'Each channel is proved to be yours, with the agreed share shown beside it.' },
];

const eyebrow = 'text-xs font-semibold uppercase tracking-[0.22em]';
const heading = 'text-3xl leading-tight tracking-tight md:text-5xl';

export default function HomePage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <section className="relative isolate overflow-hidden bg-[#0d0b18] text-white">
        <div aria-hidden="true" className="absolute inset-0 -z-10 grid grid-cols-2 grid-rows-3 gap-px bg-white/10 lg:grid-cols-3 lg:grid-rows-2">
          {heroWall.map((picture) => (
            <Photo key={picture.alt} picture={{ ...picture, alt: '' }} className="!rounded-none" sizes="(min-width: 1024px) 34vw, 50vw" priority />
          ))}
        </div>
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0d0b18]/85 via-[#0d0b18]/70 to-[#0d0b18]/35" />
        <div className={`${wrap} flex min-h-[38rem] flex-col justify-center py-24 lg:min-h-[44rem]`}>
          <p className={`${eyebrow} text-violet-300`}>Baalvion Media · Creator management company</p>
          <h1 className="mt-6 max-w-4xl text-[2.75rem] leading-[1.02] tracking-tight md:text-7xl lg:text-[5.25rem]">
            We run the business behind your channel.
          </h1>
          <p className="mt-8 max-w-xl text-lg leading-relaxed text-white/75">
            Channel management, rights protection, brand partnerships and revenue reporting for creators, brands and rights holders, on terms written down before anything starts.
          </p>
          <div className="mt-10 flex flex-wrap gap-4 text-sm font-semibold">
            <Link href="/membership" className="bg-white px-8 py-4 text-slate-950 hover:bg-violet-100">Apply as a creator</Link>
            <Link href="/brands" className="border border-white/60 px-8 py-4 hover:bg-white hover:text-slate-950">Work with creators</Link>
          </div>
        </div>
      </section>

      <TrustBand />
      <NetworkFigures />
      <Partnerships />

      <section aria-label="Who we work for" className="grid bg-[#0d0b18] text-white md:grid-cols-3">
        {audiences.map((item) => (
          <Link key={item.title} href={item.href} className="group relative isolate flex min-h-[30rem] flex-col justify-end overflow-hidden p-8 lg:min-h-[36rem] lg:p-10">
            <Photo picture={item.picture} className="!absolute inset-0 -z-10 !rounded-none transition-transform duration-700 motion-safe:group-hover:scale-105" sizes="(min-width: 768px) 34vw, 100vw" />
            <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0d0b18] via-[#0d0b18]/60 to-transparent" />
            <h2 className="text-4xl">{item.title}</h2>
            <p className="mt-3 max-w-sm text-white/80">{item.text}</p>
            <span className="mt-6 text-sm font-semibold underline underline-offset-8">{item.action}</span>
          </Link>
        ))}
      </section>

      <section aria-labelledby="services" className="py-24">
        <div className={wrap}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 id="services" className={`${heading} max-w-2xl`}>{SERVICES.length} services across {SOLUTIONS.length} practice areas</h2>
            <Link href="/marketplace" className="text-sm font-semibold underline underline-offset-8 hover:text-violet-700">View all services</Link>
          </div>
          <ul className="mt-14 grid gap-x-16 border-t border-slate-900 md:grid-cols-2">
            {SOLUTIONS.map((solution) => (
              <li key={solution.slug} className="border-b border-slate-200">
                <Link href={`/solutions/${solution.slug}`} className="group flex items-center justify-between gap-6 py-6">
                  <span>
                    <span className="block font-headline text-2xl font-bold group-hover:text-violet-700">{labelOf(solution.category)}</span>
                    <span className="mt-1 block text-sm text-slate-500">
                      {SERVICES.filter((s) => s.category === solution.category).slice(0, 3).map((s) => s.name).join(' · ')}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-2xl text-slate-300 transition-transform group-hover:translate-x-1 group-hover:text-violet-700">→</span>
                  <span className="sr-only">Explore {inSentence(solution.category)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="platform" className="bg-[#f4f3f7] py-24">
        <div className={wrap}>
          <p className={`${eyebrow} text-violet-700`}>Our platform</p>
          <h2 id="platform" className={`${heading} mt-4 max-w-3xl`}>You see what we see</h2>
          <p className="mt-5 max-w-xl text-slate-600">Creators and brands each have their own dashboard. These are real screens from it.</p>
          <div className="mt-16 space-y-20">
            {platform.map((item, index) => (
              <div key={item.shot} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
                <div className={index % 2 ? 'lg:order-2' : ''}>
                  <h3 className="text-2xl md:text-3xl">{item.title}</h3>
                  <p className="mt-4 leading-relaxed text-slate-600">{item.text}</p>
                </div>
                <ProductShot name={item.shot} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="joining" className="py-24">
        <div className={wrap}>
          <h2 id="joining" className={heading}>How creators join</h2>
          <p className="mt-5 max-w-xl text-slate-600">Applying is free, and our team reviews every application.</p>
          <ol className="mt-14 grid gap-x-10 gap-y-12 md:grid-cols-3">
            {JOINING_STEPS.map(([title, text], index) => (
              <li key={title} className="border-t-2 border-slate-900 pt-5">
                <p className="text-sm font-semibold text-violet-700">Stage {index + 1}</p>
                <h3 className="mt-2 text-2xl">{title}</h3>
                <p className="mt-2 leading-relaxed text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12 flex flex-wrap gap-4 text-sm font-semibold">
            <Link href="/membership" className="bg-slate-950 px-8 py-4 text-white hover:bg-violet-800">Apply to join</Link>
            <Link href="/how-it-works" className="px-2 py-4 underline underline-offset-8">How it works in full</Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="money" className="bg-[#0d0b18] py-24 text-white">
        <div className={`${wrap} ${columns}`}>
          <div>
            <h2 id="money" className={heading}>How money is handled</h2>
            <p className="mt-5 text-white/60">Controls built into the system, not promises.</p>
          </div>
          <dl className="grid gap-x-10 sm:grid-cols-2">
            {MONEY_RULES.map(([title, text]) => (
              <div key={title} className="border-t border-white/25 py-7">
                <dt className="text-xl font-semibold">{title}</dt>
                <dd className="mt-2 text-white/65">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="insights" className="py-24">
        <div className={wrap}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 id="insights" className={heading}>From our blog</h2>
            <Link href="/blog" className="text-sm font-semibold underline underline-offset-8 hover:text-violet-700">All articles</Link>
          </div>
          <ul className="mt-12 grid gap-10 md:grid-cols-3">
            {ARTICLES.slice(0, 3).map((article) => (
              <li key={article.slug}>
                <Link href={`/blog/${article.slug}`} className="group block">
                  <Photo picture={{ ...article.picture, alt: '' }} className="aspect-[3/2] !rounded-none" sizes="(min-width: 768px) 33vw, 100vw" />
                  <h3 className="mt-5 text-xl group-hover:text-violet-700">{article.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{article.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-14 border-t border-slate-200 pt-6 text-slate-600">
            We work with creators in {NICHES.length} content categories, from gaming and education to travel and music.{' '}
            <Link href="/niches" className="font-semibold text-slate-900 underline underline-offset-4">See all categories</Link>
          </p>
        </div>
      </section>

      <Faqs items={FAQS} />

      <section aria-labelledby="ask" className="bg-[#f4f3f7] py-24">
        <div className={`${wrap} ${columns}`}>
          <div>
            <h2 id="ask" className={heading}>Talk to us</h2>
            <p className="mt-5 text-slate-600">Creators, brands, rights holders and platform teams are all welcome.</p>
          </div>
          <div className="max-w-xl">
            <EnquiryForm type="contact" />
          </div>
        </div>
      </section>
    </main>
  );
}
