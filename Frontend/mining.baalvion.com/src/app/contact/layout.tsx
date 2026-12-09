import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Reach out to Baalvion Mining for stone and aggregate quotations, tender support and supply enquiries. Headquartered in Mumbai, India.",
  alternates: { canonical: "https://mining.baalvion.com/contact" },
  openGraph: {
    title: "Contact Us",
    description:
      "Connect with the Baalvion Mining team for trade, compliance, logistics, or partnership inquiries.",
    url: "https://mining.baalvion.com/contact",
    siteName: "Baalvion Mining",
  },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
