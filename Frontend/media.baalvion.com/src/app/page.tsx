import Link from 'next/link';
import { SolutionIndex } from '@/components/media/SolutionIndex';
import { wrap } from '@/components/media/Enterprise';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { Photo } from '@/components/media/Photo';
import { PHOTOS } from '@/lib/media/photos';
import { Partnerships } from '@/components/media/Partnerships';
import { Actions, Block, NetworkFigures, Points, Questions, Steps } from '@/components/media/Sections';
import { FEATURED_NICHES, NICHES } from '@/lib/media/content';
import { CREATOR_BENEFITS, FAQS, JOINING_STEPS, MONEY_RULES, WHAT_WE_DO } from '@/lib/media/story';

export default function HomePage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-4 text-white">
      <div className="px-3 md:px-4">
        <section className="relative overflow-hidden rounded-3xl bg-[radial-gradient(120%_120%_at_85%_10%,#7c3aed_0%,#3b1d8f_35%,#17102e_70%)] px-6 py-20 md:px-14 md:py-28">
          <div className="absolute inset-y-14 right-10 hidden w-[36%] lg:block">
            <Photo picture={PHOTOS.videographer} className="h-full !rounded-none" sizes="36vw" priority />
          </div>
          <div className="relative max-w-3xl lg:max-w-[56%]">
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

      <section aria-labelledby="services" className="bg-white py-20 text-slate-900">
        <div className={wrap}>
          <h2 id="services" className="text-3xl md:text-5xl">Our services</h2>
          <p className="mb-10 mt-4 max-w-xl text-slate-600">Eleven practice areas for creators, brands and rights holders.</p>
          <SolutionIndex heading="h3" />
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
