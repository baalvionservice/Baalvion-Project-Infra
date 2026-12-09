import type { Metadata } from "next";
import { NotYetListed } from "@/components/layout/NotYetListed";

export const metadata: Metadata = { title: "Guides", robots: { index: false, follow: true } };

export default function GuidesPage() {
  return <NotYetListed title="Guides" message="No guides have been published yet." />;
}
