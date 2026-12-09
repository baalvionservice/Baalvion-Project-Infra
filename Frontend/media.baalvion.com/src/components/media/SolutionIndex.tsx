import Link from 'next/link';
import { Photo } from './Photo';
import { SERVICES } from '@/lib/media/content';
import { inSentence, labelOf, SOLUTIONS } from '@/lib/media/solutions';

/** Every service category with its services, as rows. Used on the home and services pages. */
export function SolutionIndex({ heading: Heading = 'h2' }: { heading?: 'h2' | 'h3' }) {
  return (
    <ul>
      {SOLUTIONS.map((solution) => {
        const label = labelOf(solution.category);
        return (
          <li key={solution.slug} className="grid gap-6 border-t border-slate-900 py-10 md:grid-cols-[13rem_1fr] lg:grid-cols-[16rem_1fr_16rem] lg:gap-10">
            <Link href={`/solutions/${solution.slug}`} aria-hidden="true" tabIndex={-1}>
              <Photo picture={solution.picture} className="aspect-[4/3] !rounded-none" sizes="(min-width: 768px) 256px, 100vw" />
            </Link>
            <div>
              <Heading className="text-2xl">
                <Link href={`/solutions/${solution.slug}`} className="hover:text-violet-700">{label}</Link>
              </Heading>
              <p className="mt-3 max-w-xl leading-relaxed text-slate-600">{solution.intro}</p>
              <Link href={`/solutions/${solution.slug}`} className="mt-4 inline-block text-sm font-semibold underline underline-offset-4 hover:text-violet-700">
                Explore {inSentence(solution.category)}
              </Link>
            </div>
            <ul className="text-sm md:col-start-2 lg:col-start-auto">
              {SERVICES.filter((s) => s.category === solution.category).map((s) => (
                <li key={s.slug} className="border-b border-slate-200">
                  <Link href={`/marketplace/${s.slug}`} className="block py-2.5 hover:text-violet-700">{s.name}</Link>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
