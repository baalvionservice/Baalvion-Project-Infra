import { FIGURES, FIGURES_AS_OF } from '@/lib/media/network';

export function NetworkFigures() {
  if (!FIGURES.length) return null;
  return (
    <section aria-label="The network in figures" className="mx-auto max-w-6xl px-5 py-14 md:px-8">
      <dl className="grid gap-6 sm:grid-cols-3">
        {FIGURES.map((figure) => (
          <div key={figure.label} className="border-t border-slate-900 pt-4">
            <dt className="text-slate-600">{figure.label}</dt>
            <dd className="font-headline text-5xl font-extrabold">{figure.value}</dd>
          </div>
        ))}
      </dl>
      {FIGURES_AS_OF && <p className="mt-4 text-sm text-slate-500">Counted in {FIGURES_AS_OF}.</p>}
    </section>
  );
}
