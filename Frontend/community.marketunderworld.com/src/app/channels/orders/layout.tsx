import type { Metadata } from "next";

export const metadata: Metadata = { title: "My channel orders | Hell Road", robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
