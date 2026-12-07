import type { Metadata } from "next";
import { ProductGrid, Hero, Section, Shell } from "@/components/corporate/Blocks";

export const metadata: Metadata = { title: "Stone and aggregate products", description: "Quarry stone and crushed aggregates in sizes for construction and infrastructure.", alternates: { canonical: "https://mining.baalvion.com/products" } };

export default function Page() {
  return (
    <Shell>
      <Hero title="Stone and aggregate products" subtitle="Quarry stone and crushed aggregates in sizes for construction and infrastructure." image="hero" />
      <Section title="Our range" lead="Tell us your size, quantity and specification.">
        <ProductGrid />
      </Section>
    </Shell>
  );
}
