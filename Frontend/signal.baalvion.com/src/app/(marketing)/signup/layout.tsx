import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create a free account",
  description: "Create a free Baalvion Intelligence account for the news search API. 100 requests a day, no credit card required.",
  alternates: { canonical: "/signup" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
