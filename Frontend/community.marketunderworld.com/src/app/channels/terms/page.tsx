import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Channel marketplace terms for sellers and buyers | Hell Road",
  description: "The rules for listing and buying creator accounts on Hell Road: verification, payments, refunds, risks and privacy.",
  alternates: { canonical: "https://community.marketunderworld.com/channels/terms" },
};

const SECTIONS: [string, string[]][] = [
  ["What Hell Road does", [
    "Hell Road checks a seller's identity, reviews screenshots the seller provides for each listing, and passes buy requests on.",
    "Screenshots can be edited. They do not prove that the seller owns an account or that its figures are correct.",
    "Hell Road is not the seller. A verified badge or certificate is not an approval by YouTube, Instagram, Facebook or TikTok.",
  ]],
  ["Risk you accept", [
    "The rules of these platforms restrict selling or transferring accounts. Instagram, Facebook and TikTok do not allow it.",
    "A platform may limit, suspend or close an account before or after it changes hands. Hell Road cannot prevent or reverse this.",
    "TikTok is banned in India. Sellers in India cannot list TikTok accounts.",
  ]],
  ["Seller terms", [
    "You must be at least 18 and pass identity verification.",
    "You may list only an account that you own and have the right to hand over.",
    "Your figures and screenshots must be true and current. Unchecked figures are shown to buyers as reported by you.",
    "An account handover does not include personal data about your viewers or followers. Do not offer or send it.",
    "Hell Road may reject, remove or suspend a seller or listing, including for false figures or a complaint of ownership.",
  ]],
  ["Buyer terms", [
    "A request to buy is not a purchase and reserves nothing.",
    "Check the account and its figures yourself before you agree to buy.",
    "Do not pay anyone before Hell Road has contacted you.",
  ]],
  ["Payments and refunds", [
    "Hell Road does not take payment for account sales on this site and charges no fee for a listing or a request.",
    "Because no money is collected here, Hell Road cannot refund money paid to a seller.",
  ]],
  ["Your information", [
    "Identity documents are used only to verify you, as described in the privacy policy.",
    "When you send a buy request, Hell Road staff see your email address and message. The seller sees your message, not your email address.",
  ]],
];

export default function ChannelTermsPage() {
  return (
    <main className="min-h-screen bg-[#050508] px-4 py-24 text-gray-200">
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-black text-white">Channel marketplace terms</h1>
        {SECTIONS.map(([heading, points]) => (
          <section key={heading}>
            <h2 className="text-lg font-bold text-white">{heading}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-gray-400">
              {points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </section>
        ))}
        <p className="text-sm text-gray-500">
          These terms add to the site <Link href="/terms" className="underline">terms</Link> and{" "}
          <Link href="/privacy" className="underline">privacy policy</Link>. Questions: <Link href="/contact" className="underline">contact us</Link>.
        </p>
        <Link href="/channels" className="inline-block underline">Back to channels</Link>
      </div>
    </main>
  );
}
