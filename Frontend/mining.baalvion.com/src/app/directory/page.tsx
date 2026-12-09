import type { Metadata } from "next";
import { NotYetListed } from "@/components/layout/NotYetListed";

export const metadata: Metadata = { title: "Supplier Directory", robots: { index: false, follow: true } };

export default function DirectoryPage() {
  return <NotYetListed title="Supplier Directory" message="No suppliers are listed yet. Suppliers will appear here once they are added." />;
}
