import { PARTNERSHIPS } from '@/lib/media/partners';

export function Partnerships() {
  if (PARTNERSHIPS.length === 0) return null;
  return (
    <section aria-labelledby="partnerships" className="mx-auto max-w-6xl px-5 py-14 md:px-8">
      <h2 id="partnerships" className="text-3xl">Our partnerships</h2>
      <ul className="mt-6 flex flex-wrap gap-4">
        {PARTNERSHIPS.map((p) => (
          <li key={p.title}>
            <a href={p.proofUrl} target="_blank" rel="noopener noreferrer" className="block border border-slate-300 px-6 py-4 font-semibold hover:border-slate-900">
              {p.platform}: {p.title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
