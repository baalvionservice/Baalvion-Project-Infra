import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { CategoryArt } from '@/components/media/CategoryArt';
import { CategoryTile } from '@/components/media/CategoryTile';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { Partnerships } from '@/components/media/Partnerships';
import { CATEGORY_LIST, FEATURED_NICHES, NICHES } from '@/lib/media/content';

const promises = [
  ['A person reviews you', 'Every application is read and answered by email.'],
  ['No passwords, ever', 'Platform connections use their official sign-in.'],
  ['Terms in writing', 'Fees, scope and rights are agreed before work starts.'],
  ['No invented promises', 'We never guarantee views, sales or earnings.'],
];

const steps = [
  ['Apply', 'Send your channel link and tell us what you need.'],
  ['Review', 'We read your application and reply by email.'],
  ['Start', 'Agree services and terms, then get to work.'],
];

const nicheColours = [
  'from-violet-700 to-indigo-950',
  'from-sky-700 to-blue-950',
  'from-rose-700 to-rose-950',
  'from-fuchsia-700 to-purple-950',
  'from-amber-700 to-orange-950',
  'from-teal-700 to-slate-950',
];

export default function HomePage() {
  return (
    <main id="main-content" className="space-y-4 bg-[#121214] px-3 pb-4 text-white md:px-4">
      <section className="relative overflow-hidden rounded-3xl bg-[radial-gradient(120%_120%_at_85%_10%,#7c3aed_0%,#3b1d8f_35%,#17102e_70%)] px-6 py-24 md:px-14 md:py-36">
        <CategoryArt art="production" className="absolute -right-6 top-6 h-56 w-56 rotate-12 opacity-40 md:right-24 md:top-16 md:h-80 md:w-80 md:opacity-90" />
        <CategoryArt art="growth" className="absolute bottom-6 right-4 hidden h-52 w-52 -rotate-6 opacity-70 md:block" />
        <CategoryArt art="music" className="absolute right-[28rem] top-10 hidden h-32 w-32 rotate-12 opacity-50 xl:block" />
        <div className="relative max-w-3xl">
          <h1 className="text-6xl leading-none tracking-tight md:text-[9rem]">Create more</h1>
          <p className="mt-6 text-2xl font-semibold md:text-3xl">One home for creators and the brands behind them</p>
          <p className="mt-3 max-w-xl text-zinc-300">
            Baalvion Media is building growth, production and partnership services, opening one at a time.
          </p>
          <Link href="/marketplace" className="mt-10 inline-block rounded-xl bg-white px-8 py-4 text-sm font-bold uppercase tracking-wide text-slate-950 hover:bg-zinc-200">
            Explore marketplace
          </Link>
        </div>
      </section>

      <section className="rounded-3xl bg-primary px-4 py-14 md:px-10">
        <h2 className="text-center text-3xl md:text-5xl">
          How we <span className="text-white/60">work with creators</span>
        </h2>
        <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {promises.map(([title, text]) => (
            <li key={title} className="rounded-2xl bg-white/10 p-7">
              <h3 className="text-2xl leading-tight">{title}</h3>
              <p className="mt-3 text-sm text-white">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <Partnerships />

      <section className="py-14">
        <h2 className="mb-12 text-center">
          <span className="block text-3xl font-normal text-zinc-400 md:text-4xl">Check out our</span>
          <span className="block text-5xl uppercase tracking-tight md:text-7xl">Marketplace</span>
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORY_LIST.map((category) => <CategoryTile key={category.name} category={category} />)}
          <Link href="/marketplace" className="flex min-h-[22rem] flex-col items-start justify-between rounded-3xl sm:col-span-2 bg-black p-7 hover:bg-zinc-900">
            <span className="font-headline text-3xl font-bold leading-tight">All services for creators</span>
            <span className="grid h-14 w-14 place-items-center self-end rounded-full bg-primary" aria-hidden="true">
              <ArrowUpRight className="h-6 w-6" />
            </span>
          </Link>
        </div>
      </section>

      <section className="rounded-3xl bg-[#1d1d20] px-4 py-16 md:px-10">
        <h2 className="text-center text-3xl md:text-5xl">
          Join <span className="text-zinc-400">as a member</span>
        </h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {steps.map(([title, text], index) => (
            <li key={title} className="rounded-2xl bg-black/40 p-8">
              <p className="font-headline text-7xl font-extrabold text-primary">{index + 1}</p>
              <h3 className="mt-4 text-2xl">{title}</h3>
              <p className="mt-2 text-zinc-400">{text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 text-center">
          <Link href="/membership" className="inline-block rounded-xl bg-white px-8 py-4 text-sm font-bold uppercase text-slate-950 hover:bg-zinc-200">
            Apply for membership
          </Link>
        </div>
      </section>

      <section className="py-14">
        <h2 className="mb-10 text-center text-3xl md:text-5xl">
          Made for <span className="text-zinc-400">your niche</span>
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURED_NICHES.map((niche, index) => (
            <li key={niche.slug}>
              <Link href={`/niches/${niche.slug}`} className={`flex h-56 flex-col justify-end rounded-3xl bg-gradient-to-br p-7 transition-transform hover:-translate-y-1 ${nicheColours[index % nicheColours.length]}`}>
                <h3 className="text-3xl">{niche.name}</h3>
                <p className="mt-2 text-sm text-white">{niche.intro}</p>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-center">
          <Link href="/niches" className="inline-block rounded-xl border border-white/50 px-8 py-4 text-sm font-bold uppercase hover:bg-white hover:text-slate-950">
            See all {NICHES.length} niches
          </Link>
        </p>
      </section>

      <section className="grid gap-10 rounded-3xl bg-[#1d1d20] p-6 md:grid-cols-2 md:p-14">
        <div>
          <h2 className="text-4xl md:text-6xl">Have a question?</h2>
          <p className="mt-4 max-w-md text-zinc-400">Creators, brands and partners are all welcome to write to us.</p>
        </div>
        <div className="rounded-3xl bg-white p-6 md:p-8">
          <EnquiryForm type="contact" />
        </div>
      </section>
    </main>
  );
}
