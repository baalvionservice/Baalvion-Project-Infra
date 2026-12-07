import type { Metadata } from "next";
import { QuarryCard, Hero, Section, Shell } from "@/components/corporate/Blocks";

export const metadata: Metadata = { title: "Our quarry", description: "Mania-D Stone Quarry in Koraput district, Odisha.", alternates: { canonical: "https://mining.baalvion.com/quarry" } };

export default function Page() {
  return (
    <Shell>
      <Hero title="Our quarry" subtitle="Mania-D Stone Quarry in Koraput district, Odisha." image="quarry" />
      <Section title="Quarry facts" lead="Ask us for documents and details before you order.">
        <QuarryCard />
      </Section>
    </Shell>
  );
}
