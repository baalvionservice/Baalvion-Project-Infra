import type { Metadata } from "next";
import { About, CommitmentGrid, FactStrip, Hero, Milestones, ProductGrid, QuarryCard, Section, Sectors, ServiceGrid, Shell } from "@/components/corporate/Blocks";

export const metadata: Metadata = {
  title: "Stone quarrying, crushing and aggregate supply from Odisha",
  description: "Baalvion Mining supplies quarry stone and crushed aggregates for roads, buildings, airports and ports, from Koraput, Odisha, India.",
  alternates: { canonical: "https://mining.baalvion.com" },
};

export default function HomePage() {
  return (
    <Shell>
      <Hero tall image="hero" title="The stone behind India's roads, ports and buildings" subtitle="Quarry stone and crushed aggregates supplied from Koraput, Odisha, to buyers across India and abroad." />
      <FactStrip />
      <About />
      <Section eyebrow="Sectors" title="Material for the work that connects a country" lead="Stone graded for each layer and structure of a project.">
        <Sectors />
      </Section>
      <Section dark eyebrow="Our quarry" title="Mania-D Stone Quarry" lead="The key facts, in one place.">
        <QuarryCard />
      </Section>
      <Section eyebrow="Products" title="Crushed and graded stone" lead="From large boulders to fine stone sand.">
        <ProductGrid />
      </Section>
      <Section dark eyebrow="Services" title="One partner from enquiry to delivery" lead="Quarrying, crushing, supply and the paperwork around it.">
        <ServiceGrid />
      </Section>
      <Section tint eyebrow="Responsibility" title="Safety, environment and community" lead="The standards we commit to.">
        <CommitmentGrid />
      </Section>
      <Section eyebrow="Our journey" title="Where we have come from" lead="Two dates that mark our start.">
        <Milestones />
      </Section>
    </Shell>
  );
}
