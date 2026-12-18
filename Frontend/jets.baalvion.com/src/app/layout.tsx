import type { Metadata } from "next";
import { Archivo, Inter_Tight, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Consent from "@/components/Consent";
import { SITE_URL } from "@/lib/site";
const display = Archivo({ subsets: ["latin"], variable: "--f-display", axes: ["wdth"], weight: "variable", display: "swap" });
const body = Inter_Tight({ subsets: ["latin"], variable: "--f-body", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--f-mono", display: "swap" });
const title = "Baalvion Jets — private jet charter from any airport to anywhere in the world";
const description = "Request a private jet quote. A broker replies with aircraft options and all-in prices, 24/7.";
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title, description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: SITE_URL, siteName: "Baalvion Jets", title, description, locale: "en_IN" },
  twitter: { card: "summary_large_image", title, description },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}><body>{children}<Consent /></body></html>);
}
