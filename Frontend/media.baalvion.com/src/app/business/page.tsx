import Link from 'next/link';
import { Breadcrumbs } from '@/components/media/Breadcrumbs';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { Block, NetworkFigures, Questions } from '@/components/media/Sections';
import { generateMetadata as seo } from '@/lib/seo';
import { CATALOG_FAQS, CATALOG_OWNERS, CATALOG_SERVICES } from '@/lib/media/business';
import { NETWORK_STATUS } from '@/lib/media/story';

export const metadata = seo({
  title: 'For business',
  description: 'For broadcasters, labels, studios and catalog owners: rights records, copyright cases, channel operations and brand campaigns.',
  path: '/business',
});

export default function BusinessPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-4 text-white">
      <Breadcrumbs trail={[['For business', '/business']]} />
      <div className="px-3 pt-4 md:px-4">
        <section className="rounded-3xl bg-[radial-gradient(120%_120%_at_85%_10%,#7c3aed_0%,#3b1d8f_35%,#17102e_70%)] px-6 py-20 md:px-14 md:py-28">
          <p className="text-sm font-bold uppercase tracking-widest text-white/70">For business</p>
          <h1 className="mt-4 max-w-3xl text-4xl leading-tight tracking-tight md:text-6xl">Your catalog, looked after on YouTube and beyond</h1>
          <p className="mt-6 max-w-2xl text-lg text-zinc-200">
            Baalvion Media helps organisations that own video and music keep proof of their rights, deal with copies and claims, run channels from their archive and work with creators.
          </p>
          <div className="mt-10 flex flex-wrap gap-3 text-sm font-bold uppercase">
            <a href="#talk" className="rounded-xl bg-white px-7 py-4 text-slate-950 hover:bg-zinc-200">Talk about your catalog</a>
            <a href="#services" className="rounded-xl border border-white/50 px-7 py-4 hover:bg-white hover:text-slate-950">How we help</a>
          </div>
          <ul aria-label="Who this is for" className="mt-10 flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-widest">
            {CATALOG_OWNERS.map((owner) => <li key={owner} className="rounded-full border border-white/30 px-4 py-2">{owner}</li>)}
          </ul>
        </section>
      </div>

      <section aria-labelledby="services" className="px-3 py-12 md:px-4">
        <h2 id="services" className="mb-8 scroll-mt-24 px-3 text-3xl md:text-4xl">From proof of ownership to published work</h2>
        <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {CATALOG_SERVICES.map((service, index) => (
            <li key={service.title} className={`rounded-3xl bg-gradient-to-br p-7 ${service.gradient}`}>
              <p aria-hidden="true" className="font-headline text-4xl font-extrabold text-white/60">{String(index + 1).padStart(2, '0')}</p>
              <h3 className="mt-10 text-2xl">{service.title}</h3>
              <p className="mt-3 text-sm text-white/85">{service.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <NetworkFigures />

      <Block id="status" title="Where we stand with YouTube" intro={NETWORK_STATUS}>
        <p className="font-semibold">
          <Link href="/standards" className="underline">How we handle rights and platform rules</Link>
        </p>
      </Block>

      <Block id="questions" title="What companies ask us">
        <Questions items={CATALOG_FAQS} />
      </Block>

      <section aria-labelledby="talk" className="mx-3 grid gap-10 rounded-3xl bg-[#1d1d20] p-6 md:mx-4 md:grid-cols-2 md:p-14">
        <div>
          <h2 id="talk" className="scroll-mt-24 text-3xl md:text-5xl">Shall we talk about your catalog?</h2>
          <p className="mt-4 max-w-md text-zinc-400">
            Tell us the type of content, roughly how much there is, which countries you hold the rights for and where it is published now. A person replies by email.
          </p>
        </div>
        <div className="rounded-3xl bg-white p-6 md:p-8">
          <EnquiryForm type="service" topic="Catalog assessment" />
        </div>
      </section>
    </main>
  );
}
