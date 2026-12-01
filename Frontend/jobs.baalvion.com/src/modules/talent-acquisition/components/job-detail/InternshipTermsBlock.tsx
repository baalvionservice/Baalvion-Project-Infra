import Link from 'next/link';
import {
  INTERNSHIP_POLICY,
  INTERNSHIP_PROGRAMME_PATH,
  PPO_DISCLAIMER,
} from '@/config/internship-policy';

const TERMS = [
  {
    title: 'Fees you pay',
    body: `${INTERNSHIP_POLICY.fee}. No application, registration, internship, selection or placement fee.`,
  },
  {
    title: 'Stipend',
    body: `${INTERNSHIP_POLICY.stipend}, ${INTERNSHIP_POLICY.stipendBasis}.`,
  },
  { title: 'Duration', body: `${INTERNSHIP_POLICY.duration}.` },
  { title: 'Mode', body: `${INTERNSHIP_POLICY.mode}: ${INTERNSHIP_POLICY.modeDetail}.` },
  {
    title: 'Supervision and evaluation',
    body: 'A named mentor, a weekly review and a written evaluation every month.',
  },
  {
    title: 'Certificate',
    body: 'A completion certificate for interns who complete the internship.',
  },
];

/** Takes the place of the employee benefits band on internship listings. */
export function InternshipTermsBlock({ id }: { id: string }) {
  return (
    <section id={id} className="scroll-mt-20 bg-black text-white">
      <div className="container mx-auto max-w-[1240px] px-5 py-16 lg:py-[70px]">
        <h2 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
          Internship terms
        </h2>

        <ul className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {TERMS.map((term) => (
            <li key={term.title}>
              <h3 className="text-xl font-bold leading-tight text-white">{term.title}</h3>
              <p className="mt-2 leading-relaxed text-white/70">{term.body}</p>
            </li>
          ))}
        </ul>

        <p className="mt-10 max-w-3xl text-white/70">{PPO_DISCLAIMER}</p>
        <p className="mt-4">
          <Link href={INTERNSHIP_PROGRAMME_PATH} className="underline underline-offset-4">
            Read the full internship programme
          </Link>
        </p>
      </div>
    </section>
  );
}
