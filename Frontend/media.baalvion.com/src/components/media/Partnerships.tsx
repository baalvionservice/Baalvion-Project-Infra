import { PARTNERSHIPS } from '@/lib/media/partners';

export function Partnerships() {
  if (PARTNERSHIPS.length === 0) return null;
  return (
    <section className="rounded-3xl bg-[#1d1d20] px-4 py-12 text-center">
      <h2 className="text-3xl">Our partnerships</h2>
      <ul className="mt-8 flex flex-wrap justify-center gap-4">
        {PARTNERSHIPS.map((p) => (
          <li key={p.title}>
            <a href={p.proofUrl} target="_blank" rel="noopener noreferrer" className="block rounded-2xl bg-white/10 px-6 py-4 font-semibold hover:bg-white/20">
              {p.platform}: {p.title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
