import Link from 'next/link';
import type { Point } from '@/lib/media/story';
import { FIGURES, FIGURES_AS_OF } from '@/lib/media/network';

export function Block({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="container mx-auto px-4 py-12 md:px-6">
      <h2 id={id} className="text-3xl md:text-4xl">{title}</h2>
      {intro && <p className="mt-3 max-w-2xl text-zinc-400">{intro}</p>}
      <div className="mt-8">{children}</div>
    </section>
  );
}

export function Points({ points, columns = 3 }: { points: Point[]; columns?: 2 | 3 | 4 }) {
  const grid = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-2 lg:grid-cols-3', 4: 'md:grid-cols-2 lg:grid-cols-4' }[columns];
  return (
    <ul className={`grid gap-x-8 gap-y-8 ${grid}`}>
      {points.map(([title, text]) => (
        <li key={title} className="border-t border-white/20 pt-5">
          <h3 className="text-xl">{title}</h3>
          <p className="mt-2 text-zinc-400">{text}</p>
        </li>
      ))}
    </ul>
  );
}

export function Steps({ steps }: { steps: Point[] }) {
  return (
    <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {steps.map(([title, text], index) => (
        <li key={title} className="rounded-3xl bg-[#1d1d20] p-7">
          <p aria-hidden="true" className="font-headline text-4xl font-extrabold text-violet-400">{index + 1}</p>
          <h3 className="mt-3 text-xl">{title}</h3>
          <p className="mt-2 text-zinc-400">{text}</p>
        </li>
      ))}
    </ol>
  );
}

export function Questions({ items }: { items: Point[] }) {
  return (
    <div className="max-w-3xl divide-y divide-white/15 border-y border-white/15">
      {items.map(([question, answer]) => (
        <details key={question} className="py-4">
          <summary className="cursor-pointer font-semibold">{question}</summary>
          <p className="mt-2 text-zinc-400">{answer}</p>
        </details>
      ))}
    </div>
  );
}

export function NetworkFigures() {
  if (!FIGURES.length) return null;
  return (
    <section aria-label="The network in figures" className="container mx-auto px-4 py-10 md:px-6">
      <dl className="grid gap-6 sm:grid-cols-3">
        {FIGURES.map((figure) => (
          <div key={figure.label} className="border-t border-white/20 pt-4">
            <dt className="text-zinc-400">{figure.label}</dt>
            <dd className="font-headline text-5xl font-extrabold">{figure.value}</dd>
          </div>
        ))}
      </dl>
      {FIGURES_AS_OF && <p className="mt-4 text-sm text-zinc-500">Counted in {FIGURES_AS_OF}.</p>}
    </section>
  );
}

export function Actions({ primary, secondary }: { primary: [string, string]; secondary?: [string, string] }) {
  return (
    <div className="flex flex-wrap gap-3 text-sm font-bold uppercase">
      <Link href={primary[1]} className="rounded-xl bg-white px-7 py-4 text-slate-950 hover:bg-zinc-200">{primary[0]}</Link>
      {secondary && (
        <Link href={secondary[1]} className="rounded-xl border border-white/50 px-7 py-4 hover:bg-white hover:text-slate-950">{secondary[0]}</Link>
      )}
    </div>
  );
}
