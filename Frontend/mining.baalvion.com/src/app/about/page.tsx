import type { Metadata } from "next";
import { About, Hero, Milestones, Section, Sectors, Shell } from "@/components/corporate/Blocks";

export const metadata: Metadata = {
  title: "About us",
  description: "Baalvion Mining is the quarry and stone supply business of Baalvion Industries Private Limited, based in Odisha, India.",
  alternates: { canonical: "https://mining.baalvion.com/about" },
};

const principles = [
  ["Say what is true", "We quote what we can supply and tell buyers when we cannot."],
  ["Put safety first", "Work stops when it is unsafe."],
  ["Respect the place", "We work within our lease and approvals, alongside our neighbours."],
  ["Keep our word", "Agreed sizes, quantities and delivery programmes matter to us."],
];

const company = [
  ["Operating name", "Baalvion Mining"],
  ["Legal company", "Baalvion Industries Private Limited"],
  ["Corporate Identification Number", "U43121OD2025PTC048479"],
  ["Director", "Dilip Kumar Kuldeep"],
  ["Registered office", "C/o Dilip Kumar Kuldeep, Upper Mania, PO Pakjhola, Semiliguda, Koraput, Odisha 764036, India"],
  ["Headquarters", "Altamount Road, Lodha Altamount, Mumbai, Maharashtra 400026, India"],
];

export default function AboutPage() {
  return (
    <Shell>
      <Hero image="bridge" title="A young company building with stone" subtitle="Quarry stone and crushed aggregates from Odisha for the projects that connect people and places." />
      <About />
      <Section eyebrow="Purpose" title="Our mission and vision" lead="Where we are heading.">
        <div className="grid gap-10 md:grid-cols-2">
          <div className="border-t-4 border-amber-500 pt-6">
            <h3 className="font-headline text-2xl font-bold">Mission</h3>
            <p className="mt-3 text-lg text-slate-600">To supply construction and infrastructure projects with dependable stone, with clear information and honest dealing.</p>
          </div>
          <div className="border-t-4 border-amber-500 pt-6">
            <h3 className="font-headline text-2xl font-bold">Vision</h3>
            <p className="mt-3 text-lg text-slate-600">To become a trusted stone supplier from Odisha to buyers across India and abroad.</p>
          </div>
        </div>
      </Section>
      <Section dark eyebrow="Principles" title="How we intend to work" lead="Four rules we hold ourselves to.">
        <div className="grid gap-x-12 md:grid-cols-2">
          {principles.map(([title, text]) => (
            <div key={title} className="border-t border-white/20 py-8">
              <h3 className="font-headline text-2xl font-bold">{title}</h3>
              <p className="mt-3 text-slate-300">{text}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section eyebrow="Sectors" title="Who we supply for" lead="Stone graded for each kind of work.">
        <Sectors />
      </Section>
      <Section tint eyebrow="Company" title="Company details" lead="The legal facts behind the name.">
        <dl className="grid gap-x-12 md:grid-cols-2">
          {company.map(([label, value]) => (
            <div key={label} className="border-t border-slate-300 py-5">
              <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">{label}</dt>
              <dd className="mt-2 text-lg font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section eyebrow="Our journey" title="Where we have come from" lead="Two dates that mark our start.">
        <Milestones />
      </Section>
    </Shell>
  );
}
