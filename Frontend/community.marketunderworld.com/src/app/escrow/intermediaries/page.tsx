import type { Metadata } from "next";
import Directory from "./directory";

export const metadata: Metadata = {
  title: "Intermediaries",
  description: "Approved intermediaries on Hell Road who help members buy USDT, trade crypto and set up accounts. Compare their services and request a trade.",
  alternates: { canonical: "https://community.marketunderworld.com/escrow/intermediaries" },
};

export default function Page() {
  return <Directory />;
}
