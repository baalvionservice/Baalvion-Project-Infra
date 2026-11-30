import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { CategoryArt } from '@/components/media/CategoryArt';
import { CategoryTile } from '@/components/media/CategoryTile';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { Photo } from '@/components/media/Photo';
import { PHOTOS } from '@/lib/media/photos';
import { Partnerships } from '@/components/media/Partnerships';
import { Actions, Block, NetworkFigures, Points, Questions, Steps } from '@/components/media/Sections';
import { CATEGORY_LIST, FEATURED_NICHES, NICHES } from '@/lib/media/content';
import { CREATOR_BENEFITS, FAQS, JOINING_STEPS, MONEY_RULES, WHAT_WE_DO } from '@/lib/media/story';

export default function HomePage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-4 text-white">
      <div className="px-3 md:px-4">
        <section className="relative overflow-hidden rounded-3xl bg-[radial-gradient(120%_120%_at_85%_10%,#7c3aed_0%,#3b1d8f_35%,#17102e_70%)] px-6 py-20 md:px-14 md:py-28">
          <CategoryArt art="production" className="absolute -right-6 top-6 h-48 w-48 rotate-12 opacity-30 lg:right-20 lg:top-14 lg:h-72 lg:w-72 lg:opacity-90" />
          <CategoryArt art="growth" className="absolute bottom-6 right-4 hidden h-48 w-48 -rotate-6 opacity-70 lg:block" />
          <div className="relative max-w-3xl">
            <h1 className="text-4xl leading-tight tracking-tight md:text-6xl">Channel management and brand partnerships for creators</h1>
            <p className="mt-6 max-w-2xl text-lg text-zinc-200">
              Baalvion Media helps creators run their channels, protect their work, understand their earnings and work with brands, on terms written down before anything starts.
            </p>
            <div className="mt-10">
              <Actions primary={['Apply as a creator', '/membership']} secondary={['I am a brand', '/brands']} />
            </div>
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 px-3 sm:grid-cols-3 md:px-4">
        {[PHOTOS.creatorDesk, PHOTOS.crew, PHOTOS.creatorMic].map((picture) => (
          <Photo key={picture.alt} picture={picture} className="aspect-[4/3]" sizes="(min-width: 640px) 33vw, 100vw" />
        ))}
      </div>

      <NetworkFigures />
      <Partnerships />

      <Block id="what" title="What we do">
        <Points points={WHAT_WE_DO} columns={4} />
      </Block>

      <Block id="why" title="Why creators partner with us" intro="What you can expect once you work with us.">
        <Points points={CREATOR_BENEFITS} />
      </Block>

      <Block id="joining" title="Onboarding process">
        <Steps steps={JOINING_STEPS} />
        <p className="mt-6"><Link href="/how-it-works" className="font-semibold underline">See how it works in full</Link></p>
      </Block>

      <Block id="money" title="Payments and reporting">
        <Points points={MONEY_RULES} columns={4} />
      </Block>

      <section aria-labelledby="services" className="px-3 py-12 md:px-4">
        <h2 id="services" className="mb-8 px-3 text-3xl md:text-4xl">Services</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORY_LIST.map((category) => <CategoryTile key={category.name} category={category} />)}
          <Link href="/marketplace" className="flex min-h-[22rem] flex-col items-start justify-between rounded-3xl bg-black p-7 hover:bg-zinc-900">
            <span className="font-headline text-3xl font-bold leading-tight">All services</span>
            <span className="grid h-14 w-14 place-items-center self-end rounded-full bg-primary" aria-hidden="true">
              <ArrowUpRight className="h-6 w-6" />
            </span>
          </Link>
        </div>
      </section>

      <Block id="niches" title="Content categories">
        <ul className="flex flex-wrap gap-3">
          {FEATURED_NICHES.map((niche) => (
            <li key={niche.slug}>
              <Link href={`/niches/${niche.slug}`} className="inline-block rounded-xl border border-white/25 px-5 py-3 hover:bg-white hover:text-slate-950">{niche.name}</Link>
            </li>
          ))}
          <li>
            <Link href="/niches" className="inline-block px-3 py-3 font-semibold underline">All {NICHES.length} niches</Link>
          </li>
        </ul>
      </Block>

      <Block id="questions" title="Frequently asked questions">
        <Questions items={FAQS} />
      </Block>

      <section aria-labelledby="ask" className="mx-3 grid gap-10 rounded-3xl bg-[#1d1d20] p-6 md:mx-4 md:grid-cols-2 md:p-14">
        <div>
          <h2 id="ask" className="text-3xl md:text-5xl">Contact our team</h2>
          <p className="mt-4 max-w-md text-zinc-400">Creators, brands, rights holders and platform teams are all welcome to write to us.</p>
        </div>
        <div className="rounded-3xl bg-white p-6 md:p-8">
          <EnquiryForm type="contact" />
        </div>
      </section>
    </main>
  );
}
