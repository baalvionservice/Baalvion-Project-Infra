import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Channel marketplace terms for sellers and buyers | Hell Road",
  description: "The rules for listing and buying creator accounts on Hell Road: verification, payments, refunds, risks and privacy.",
  alternates: { canonical: "https://community.marketunderworld.com/channels/terms" },
};

const SECTIONS: [string, string[]][] = [
  ["What Hell Road does", [
    "Hell Road approves sellers, reviews screenshots the seller provides for each listing, and passes buy requests on.",
    "Identity verification is not required at present. A store says whether that seller's identity has been verified.",
    "Screenshots can be edited. They do not prove that the seller owns an account or that its figures are correct.",
    "Hell Road is not the seller. A badge or certificate is not an approval by YouTube, Instagram, Facebook or TikTok.",
  ]],
  ["Risk you accept", [
    "The rules of these platforms restrict selling or transferring accounts. Instagram, Facebook and TikTok do not allow it.",
    "A platform may limit, suspend or close an account before or after it changes hands. Hell Road cannot prevent or reverse this.",
    "TikTok is banned in India. Sellers in India cannot list TikTok accounts.",
  ]],
  ["Seller terms", [
    "You must be at least 18.",
    "Hell Road may require identity verification later, with at least 60 days' notice. After that date, sellers without it are not shown.",
    "You may list YouTube channels once approved. Instagram, Facebook and TikTok must first be enabled on your store by Hell Road, which may refuse or withdraw this.",
    "You may list only an account that you own and have the right to hand over.",
    "Your figures and screenshots must be true and current. Unchecked figures are shown to buyers as reported by you.",
    "An account handover does not include personal data about your viewers or followers. Do not offer or send it.",
    "Hell Road may reject, remove or suspend a seller or listing, including for false figures or a complaint of ownership.",
  ]],
  ["Buyer terms", [
    "A request to buy is not a purchase and reserves nothing.",
    "Never pay a seller directly, outside this site.",
    "Check the account and its figures yourself before you agree to buy.",
  ]],
  ["Buy now: payment", [
    "Buy now is offered only on some YouTube listings by sellers in India, in Indian rupees. Where a listing has no Buy now button, no payment is taken on this site.",
    "Payments are processed by Razorpay. The seller's share is held until the sale is completed.",
    "Hell Road keeps a commission from the seller's share. It is 10% of the price, or less if the seller holds a paid membership: 7% for Global Elite, 5% for VIP and 3% for Exclusive. The rate is fixed when the order is made. The buyer pays the listed price.",
  ]],
  ["Buy now: handover", [
    "The seller has 3 days after payment to add the buyer's Google account as an owner of the channel and mark it handed over.",
    "YouTube makes a new owner wait 7 days before they can become primary owner. The seller must then make the buyer primary owner and remove themselves.",
    "The buyer has 14 days from the handover mark to confirm or report a problem.",
  ]],
  ["Buy now: refunds", [
    "If the seller does not mark the channel handed over within 3 days, the full amount is refunded.",
    "If the buyer confirms, or reports no problem within 14 days, the seller is paid and the sale is final. No refund is made after that.",
    "If the buyer reports a problem in time, the money stays held while Hell Road reviews it and decides to pay the seller or refund the buyer.",
    "A refund reaches the buyer's account within the time the bank or card issuer takes, usually a few working days.",
  ]],
  ["Your information", [
    "Identity documents are used only to verify you, as described in the privacy policy.",
    "When you send a buy request, Hell Road staff see your email address and message. The seller sees your message, not your email address.",
    "When you use Buy now, the seller is given the Google account email you enter, after payment, so the channel can be handed over.",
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
