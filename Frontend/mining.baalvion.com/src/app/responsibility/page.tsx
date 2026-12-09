import type { Metadata } from "next";
import { CommitmentGrid, Hero, Section, Shell } from "@/components/corporate/Blocks";

export const metadata: Metadata = { title: "Safety, environment and community", description: "The standards we commit to wherever we work.", alternates: { canonical: "https://mining.baalvion.com/responsibility" } };

export default function Page() {
  return (
    <Shell>
      <Hero title="Safety, environment and community" subtitle="The standards we commit to wherever we work." image="port" />
      <Section title="Our commitments" lead="These are commitments, and we will report progress as it happens.">
        <CommitmentGrid />
      </Section>
    </Shell>
  );
}
