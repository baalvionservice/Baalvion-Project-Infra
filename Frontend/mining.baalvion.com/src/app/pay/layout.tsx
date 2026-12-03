import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pay a quotation",
  description: "Pay an amount quoted by Baalvion Mining for stone, aggregates or services.",
  alternates: { canonical: "https://mining.baalvion.com/pay" },
};

export default function PayLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
