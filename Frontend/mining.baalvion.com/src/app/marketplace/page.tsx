import type { Metadata } from "next";
import { NotYetListed } from "@/components/layout/NotYetListed";

export const metadata: Metadata = { title: "Marketplace", robots: { index: false, follow: true } };

export default function MarketplacePage() {
  return <NotYetListed title="Marketplace" message="There are no mineral listings yet. Listings will appear here once they are published." />;
}
