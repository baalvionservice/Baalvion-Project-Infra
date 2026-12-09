import type { Metadata } from "next";
import { Hero, Section, Shell } from "@/components/corporate/Blocks";

export const metadata: Metadata = {
  title: "Careers",
  description: "Careers at Baalvion Mining: quarry, crushing, transport, safety and sales roles from Odisha, India.",
  alternates: { canonical: "https://mining.baalvion.com/careers" },
};

const areas = [
  ["Quarry operations", "Machine operators, drilling and loading teams, and site supervisors."],
  ["Crushing and quality", "Plant operators, maintenance and material testing."],
  ["Transport and dispatch", "Drivers, weighbridge and dispatch coordination."],
  ["Safety and environment", "People who keep our teams and neighbours safe."],
  ["Sales and tenders", "Quotations, buyer relations and tender documents."],
  ["Office and accounts", "Administration, compliance and finance."],
];

const values = [
  ["Safety", "Everyone has the right to stop unsafe work."],
  ["Learning", "We want people to build skills as the company grows."],
  ["Fairness", "Hiring is on merit, without discrimination."],
];

export default function CareersPage() {
  return (
    <Shell>
      <Hero image="road" title="Build your career with us" subtitle="We are an early-stage company. The people who join now help shape how we work." />
      <Section eyebrow="Working here" title="What we stand for" lead="The kind of employer we intend to be.">
        <div className="grid gap-6 md:grid-cols-3">
          {values.map(([title, text]) => (
            <div key={title} className="border-t-4 border-amber-500 bg-stone-100 p-8">
              <h3 className="font-headline text-2xl font-bold">{title}</h3>
              <p className="mt-3 text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section dark eyebrow="Areas of work" title="Where you could fit" lead="These are areas of interest, not advertised vacancies.">
        <div className="grid gap-x-12 md:grid-cols-2 lg:grid-cols-3">
          {areas.map(([title, text]) => (
            <div key={title} className="border-t border-white/20 py-8">
              <h3 className="font-headline text-xl font-bold">{title}</h3>
              <p className="mt-3 text-slate-300">{text}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section eyebrow="Apply" title="Register your interest" lead="There are no advertised openings at the moment. Send your CV and a short note, and we will contact you when a suitable role opens.">
        <a href="mailto:careers@baalvion.com" className="inline-block bg-amber-500 px-8 py-4 text-sm font-bold uppercase tracking-wider text-slate-950 hover:bg-amber-400">
          Email careers@baalvion.com
        </a>
        <p className="mt-4 text-sm text-slate-500">We never ask applicants to pay a fee.</p>
      </Section>
    </Shell>
  );
}
