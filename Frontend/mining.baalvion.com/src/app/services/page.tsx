import type { Metadata } from "next";
import { ServiceGrid, Hero, Section, Shell } from "@/components/corporate/Blocks";

export const metadata: Metadata = { title: "Services", description: "Quarrying, crushing, supply, transport and tender support.", alternates: { canonical: "https://mining.baalvion.com/services" } };

export default function Page() {
  return (
    <Shell>
      <Hero title="Services" subtitle="Quarrying, crushing, supply, transport and tender support." image="quarry" />
      <Section title="How we help" lead="One point of contact from enquiry to delivery.">
        <ServiceGrid />
      </Section>
    </Shell>
  );
}
