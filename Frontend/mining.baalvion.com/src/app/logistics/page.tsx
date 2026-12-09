import type { Metadata } from "next";
import { NotYetListed } from "@/components/layout/NotYetListed";

export const metadata: Metadata = { title: "Logistics Providers", robots: { index: false, follow: true } };

export default function LogisticsPage() {
  return <NotYetListed title="Logistics Providers" message="No logistics providers are listed yet." />;
}
