/**
 * @file marketing.tsx
 * @description Server-rendered building blocks for the public pages. They render
 * plain HTML (no client JS, no scroll animations hiding text) so that people,
 * search engines and AI crawlers all read the same complete copy. Copy itself
 * lives in src/content/site.ts; these components only lay it out.
 */

import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Clock3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Audience, Faq, Feature } from '@/content/site';

export function Section({
  id,
  children,
  tone = 'plain',
  className,
}: {
  id?: string;
  children: ReactNode;
  tone?: 'plain' | 'muted';
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        'px-4 md:px-10 py-20 md:py-24 border-b border-white/5 scroll-mt-20',
        tone === 'muted' && 'bg-slate-900/30',
        className,
      )}
    >
      <div className="max-w-6xl mx-auto">{children}</div>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lede,
  as: Tag = 'h2',
}: {
  eyebrow?: string;
  title: ReactNode;
  lede?: ReactNode;
  as?: 'h1' | 'h2';
}) {
  return (
    <div className="max-w-3xl space-y-4 mb-12">
      {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">{eyebrow}</p>}
      <Tag
        className={cn(
          'font-black tracking-tight text-white leading-tight',
          Tag === 'h1' ? 'text-4xl md:text-6xl' : 'text-3xl md:text-4xl',
        )}
      >
        {title}
      </Tag>
      {lede && <p className="text-lg text-slate-300 leading-relaxed">{lede}</p>}
    </div>
  );
}

export function StatusBadge({ status }: { status: Feature['status'] }) {
  return status === 'available' ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Available in beta
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
      <Clock3 className="h-3.5 w-3.5" aria-hidden /> Coming soon
    </span>
  );
}

export function FeatureGrid({ features }: { features: Feature[] }) {
  return (
    <ul className="grid gap-5 md:grid-cols-2">
      {features.map((f) => (
        <li key={f.id} className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-white">{f.title}</h3>
            <StatusBadge status={f.status} />
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">{f.description}</p>
        </li>
      ))}
    </ul>
  );
}

export function Steps({ steps }: { steps: ReadonlyArray<{ title: string; description: string }> }) {
  return (
    <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
      {steps.map((s, i) => (
        <li key={s.title} className="rounded-2xl border border-white/10 bg-slate-950 p-6 space-y-3">
          <span className="block text-3xl font-black text-primary/60 tabular-nums" aria-hidden>
            {String(i + 1).padStart(2, '0')}
          </span>
          <h3 className="text-lg font-bold text-white">{s.title}</h3>
          <p className="text-sm text-slate-300 leading-relaxed">{s.description}</p>
        </li>
      ))}
    </ol>
  );
}

export function AudienceCards({ audiences }: { audiences: Audience[] }) {
  return (
    <ul className="grid gap-5 md:grid-cols-3">
      {audiences.map((a) => (
        <li key={a.id}>
          <Link
            href={a.path}
            className="group flex h-full flex-col gap-4 rounded-2xl border border-white/10 bg-slate-900/50 p-6 transition-colors hover:border-primary/50"
          >
            <h3 className="text-xl font-bold text-white">{a.name}</h3>
            <p className="text-sm text-slate-400 leading-relaxed">{a.who}</p>
            <p className="text-sm text-slate-200 leading-relaxed">{a.outcome}</p>
            <span className="mt-auto inline-flex items-center text-sm font-semibold text-primary">
              {a.navLabel} <ArrowRight className="ml-1.5 h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Accessible FAQ: native <details>, so answers are in the HTML and work without JS. */
export function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-slate-900/40">
      {faqs.map((f) => (
        <details key={f.question} className="group p-6 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-left">
            <h3 className="text-base md:text-lg font-semibold text-white">{f.question}</h3>
            <span className="mt-1 text-primary transition-transform group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <p className="mt-4 text-slate-300 leading-relaxed">{f.answer}</p>
        </details>
      ))}
    </div>
  );
}

type Cta = { label: string; href: string };

export function CtaButtons({ primary, secondary }: { primary: Cta; secondary?: Cta }) {
  return (
    <div className="flex flex-wrap gap-4">
      <Button className="h-12 px-7 rounded-xl font-semibold group" asChild>
        <Link href={primary.href}>
          {primary.label}
          <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
      </Button>
      {secondary && (
        <Button variant="outline" className="h-12 px-7 rounded-xl font-semibold border-white/15 bg-white/5 text-white hover:bg-white/10" asChild>
          <Link href={secondary.href}>{secondary.label}</Link>
        </Button>
      )}
    </div>
  );
}

export function CtaBand({ title, body, primary, secondary }: { title: string; body: string; primary: Cta; secondary?: Cta }) {
  return (
    <section className="px-4 md:px-10 py-24">
      <div className="max-w-3xl mx-auto text-center space-y-6">
        <h2 className="text-3xl md:text-4xl font-black tracking-tight text-white">{title}</h2>
        <p className="text-lg text-slate-300 leading-relaxed">{body}</p>
        <div className="flex justify-center">
          <CtaButtons primary={primary} secondary={secondary} />
        </div>
      </div>
    </section>
  );
}

/** Simple two-column "problem → what changes" list used on audience pages. */
export function BeforeAfter({ rows }: { rows: Array<{ before: string; after: string }> }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-900/70 text-slate-400">
          <tr>
            <th scope="col" className="p-4 font-semibold">Today</th>
            <th scope="col" className="p-4 font-semibold">With Baalvion Trade</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">
          {rows.map((r) => (
            <tr key={r.before} className="align-top">
              <td className="p-4 text-slate-400 leading-relaxed">{r.before}</td>
              <td className="p-4 text-slate-200 leading-relaxed">{r.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
