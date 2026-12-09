// Layout pieces for the service pages: ruled, wide and quiet, with no boxed cards or icons.
import Link from 'next/link';
import { EnquiryForm } from './EnquiryForm';
import { Photo } from './Photo';
import { Breadcrumbs, type Crumb } from './Breadcrumbs';
import type { Picture } from '@/lib/media/photos';
import type { Point } from '@/lib/media/story';
import type { Service } from '@/lib/media/content';
import { SERVICE_DETAILS } from '@/lib/media/service-details';

export const wrap = 'mx-auto max-w-6xl px-5 md:px-8';
export const columns = 'grid gap-10 lg:grid-cols-[20rem_1fr] lg:gap-20';

export function Hero({ eyebrow, title, intro, trail, picture, primary = ['Speak to our team', '#enquire'], secondary = ['Rights and platform standards', '/standards'] }: {
  eyebrow: string;
  title: React.ReactNode;
  intro: string;
  trail: Crumb[];
  picture: Picture;
  primary?: [string, string] | null;
  secondary?: [string, string] | null;
}) {
  return (
    <section className="bg-[#0d0b18] text-white">
      <Breadcrumbs trail={trail} />
      <div className={`${wrap} grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[1.15fr_1fr]`}>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-300">{eyebrow}</p>
          <h1 className="mt-5 text-4xl leading-[1.12] tracking-tight md:text-[3.25rem]">{title}</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/70">{intro}</p>
          {(primary || secondary) && (
            <div className="mt-10 flex flex-wrap gap-4 text-sm font-semibold">
              {primary && <Link href={primary[1]} className="bg-white px-7 py-4 text-slate-950 hover:bg-violet-100">{primary[0]}</Link>}
              {secondary && <Link href={secondary[1]} className="px-2 py-4 underline underline-offset-8">{secondary[0]}</Link>}
            </div>
          )}
        </div>
        <Photo picture={picture} className="aspect-[4/3] !rounded-none" sizes="(min-width: 1024px) 45vw, 100vw" priority />
      </div>
    </section>
  );
}

export function OnThisPage({ items }: { items: [name: string, id: string][] }) {
  return (
    <nav aria-label="On this page" className="sticky top-16 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <ul className={`${wrap} flex gap-8 overflow-x-auto text-sm font-medium text-slate-600`}>
        {items.map(([name, id]) => (
          <li key={id} className="shrink-0"><a href={`#${id}`} className="block py-4 hover:text-slate-950">{name}</a></li>
        ))}
      </ul>
    </nav>
  );
}

export function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-x-10 gap-y-2 text-sm sm:grid-cols-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <span aria-hidden="true" className="mt-2 h-px w-3 shrink-0 bg-violet-700" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/** One service as a ruled entry listing what the client receives. */
export function ServiceEntry({ service }: { service: Service }) {
  return (
    <article className="border-t border-slate-900 py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-2xl">{service.name}</h3>
        <Link href={`/marketplace/${service.slug}`} className="text-sm font-semibold underline underline-offset-4 hover:text-violet-700">
          Service details<span className="sr-only">: {service.name}</span>
        </Link>
      </div>
      <p className="mb-5 mt-3 max-w-2xl leading-relaxed text-slate-600">{service.summary}</p>
      <Bullets items={SERVICE_DETAILS[service.slug].gets} />
    </article>
  );
}

export function Process({ title, steps }: { title: string; steps: Point[] }) {
  return (
    <section id="process" aria-labelledby="process-title" className="scroll-mt-32 bg-[#f4f3f7] py-20">
      <div className={wrap}>
        <h2 id="process-title" className="text-3xl md:text-4xl">{title}</h2>
        <ol className={`mt-12 grid gap-8 md:gap-5 ${steps.length === 5 ? 'md:grid-cols-5' : 'md:grid-cols-4'}`}>
          {steps.map(([name, text], index) => (
            <li key={name} className="border-t-2 border-slate-900 pt-4">
              <p className="text-sm font-semibold text-violet-700">Stage {index + 1}</p>
              <h3 className="mt-2 text-xl">{name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Standards({ items, note }: { items: Point[]; note?: string }) {
  return (
    <section id="standards" aria-labelledby="standards-title" className="scroll-mt-32 bg-[#0d0b18] py-20 text-white">
      <div className={`${wrap} ${columns}`}>
        <div>
          <h2 id="standards-title" className="text-3xl md:text-4xl">The standards we work to</h2>
          {note && <p className="mt-4 text-white/60">{note}</p>}
        </div>
        <dl className="grid gap-x-10 sm:grid-cols-2">
          {items.map(([name, text]) => (
            <div key={name} className="border-t border-white/25 py-6">
              <dt className="text-xl font-semibold">{name}</dt>
              <dd className="mt-2 text-white/65">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function Faqs({ items }: { items: Point[] }) {
  return (
    <section id="questions" aria-labelledby="questions-title" className={`${wrap} ${columns} scroll-mt-32 border-b border-slate-200 py-20`}>
      <h2 id="questions-title" className="text-3xl md:text-4xl">Frequently asked questions</h2>
      <div className="border-t border-slate-900">
        {items.map(([question, answer]) => (
          <details key={question} className="group border-b border-slate-200 py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
              {question}
              <span aria-hidden="true" className="text-2xl text-violet-700 group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 max-w-2xl text-slate-600">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Enquire({ topic, text }: { topic: string; text: string }) {
  return (
    <section id="enquire" aria-labelledby="enquire-title" className={`${wrap} ${columns} scroll-mt-32 py-20`}>
      <div>
        <h2 id="enquire-title" className="text-3xl md:text-4xl">Speak to our team</h2>
        <p className="mt-4 text-slate-600">{text}</p>
        <p className="mt-6 text-sm text-slate-600">
          Creators can also <Link href="/membership" className="font-semibold underline underline-offset-4">apply to join</Link>.
          Brands can <Link href="/auth/signup/brand" className="font-semibold underline underline-offset-4">register a company account</Link>.
        </p>
      </div>
      <div className="max-w-xl">
        <EnquiryForm type="service" topic={topic} />
      </div>
    </section>
  );
}

/** A ruled section: heading on the left, content on the right. */
export function Section({ id, title, intro, shaded = false, children }: {
  id: string;
  title: string;
  intro?: string;
  shaded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-32 border-b border-slate-200 py-20 ${shaded ? 'bg-[#f4f3f7]' : ''}`}>
      <div className={`${wrap} ${columns}`}>
        <div>
          <h2 id={`${id}-title`} className="text-3xl leading-tight md:text-4xl">{title}</h2>
          {intro && <p className="mt-4 leading-relaxed text-slate-600">{intro}</p>}
        </div>
        <div>{children}</div>
      </div>
    </section>
  );
}

export function Rows({ points }: { points: Point[] }) {
  return (
    <dl className="grid gap-x-10 sm:grid-cols-2">
      {points.map(([name, text]) => (
        <div key={name} className="border-t border-slate-900 py-6">
          <dt className="text-xl font-semibold">{name}</dt>
          <dd className="mt-2 leading-relaxed text-slate-600">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stages({ steps }: { steps: Point[] }) {
  return (
    <ol className="border-t border-slate-900">
      {steps.map(([name, text], index) => (
        <li key={name} className="grid gap-x-8 gap-y-1 border-b border-slate-200 py-6 sm:grid-cols-[5rem_14rem_1fr]">
          <p className="text-sm font-semibold text-violet-700">Stage {index + 1}</p>
          <h3 className="text-xl">{name}</h3>
          <p className="leading-relaxed text-slate-600">{text}</p>
        </li>
      ))}
    </ol>
  );
}

export function Checklist({ items }: { items: string[] }) {
  return (
    <ul className="border-t border-slate-900">
      {items.map((item) => <li key={item} className="border-b border-slate-200 py-5 text-lg">{item}</li>)}
    </ul>
  );
}

export function Facts({ items }: { items: [label: string, value: React.ReactNode][] }) {
  return (
    <dl className="border-t border-slate-900">
      {items.map(([label, value]) => (
        <div key={label} className="grid gap-1 border-b border-slate-200 py-5 sm:grid-cols-[16rem_1fr]">
          <dt className="text-slate-500">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
