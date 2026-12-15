"use client"

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X, ChevronDown } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GridBackground } from "@/components/access/grid-background";
import { TierCard, type TierCardData } from "@/components/access/tier-card";
import { getCommunity, type MembershipStatus } from "@/lib/api/community";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";

const TIERS: (TierCardData & { slug: string; redirectTo: string })[] = [
  {
    level: "Access Tier 1",
    name: "Marketplace Access",
    priceLabel: "$100 USD",
    slug: "marketplace-access",
    redirectTo: "/marketplace",
    ctaLabel: "Join for $100",
    features: [
      "Buy from marketplace sellers",
      "Post and reply in the forum and community chat",
      "Apply to casting calls and jobs",
      "10% commission on your channel sales",
      "A member badge on your public profile and forum posts",
      "Priority support: your tickets go to the top of our queue",
    ],
  },
  {
    level: "Access Tier 2",
    name: "Global Elite Access",
    priceLabel: "$250 USD",
    slug: "global-elite",
    redirectTo: "/forum",
    ctaLabel: "Join for $250",
    tone: "elite",
    badge: "Elite",
    features: [
      "Everything in Marketplace Access, plus:",
      "Early access to new marketplace features",
      "7% commission on your channel sales (10% at Marketplace Access)",
    ],
  },
  {
    level: "Access Tier 3",
    name: "VIP Access",
    priceLabel: "$1,000 USD",
    slug: "vip-access",
    redirectTo: "/forum",
    ctaLabel: "Join for $1,000",
    tone: "vip",
    badge: "VIP",
    features: [
      "Everything in Global Elite Access, plus:",
      "5% commission on your channel sales",
    ],
  },
  {
    level: "Access Tier 4",
    name: "Exclusive Member",
    priceLabel: "$3,000 USD",
    slug: "exclusive-member",
    redirectTo: "/forum",
    ctaLabel: "Join for $3,000",
    tone: "exclusive",
    badge: "Exclusive",
    features: [
      "Everything in VIP Access, plus:",
      "First invitation to new elite parties and events",
      "3% commission on your channel sales",
    ],
  },
];

/** What each level includes, in the order of TIERS. */
const COMPARE: [string, boolean | string, boolean | string, boolean | string, boolean | string][] = [
  ["Buy from marketplace sellers", true, true, true, true],
  ["Post in the forum and community chat", true, true, true, true],
  ["Apply to casting calls and jobs", true, true, true, true],
  ["Member badge on your public profile and forum posts", true, true, true, true],
  ["Priority support: tickets go to the top of the queue", true, true, true, true],
  ["Our commission on your channel sales", "10%", "7%", "5%", "3%"],
  ["Early access to new marketplace features", false, true, true, true],
  ["First invitation to new elite parties and events", false, false, false, true],
];

const FAQS = [
  {
    q: "How do I pay?",
    a: "Choose a tier, pick Bitcoin, USDT (TRC20, BEP20, ERC20 or Solana) or Binance Pay, and send the exact amount to the address or QR shown. Then attach a screenshot of the payment and send it for review.",
  },
  {
    q: "How long until I get access?",
    a: "An admin checks every payment by hand. The wait time is shown on your payment screen and is between 5 and 30 minutes. Your access switches on as soon as it is confirmed, and you can see the status on the same page.",
  },
  {
    q: "Is it a one-time fee?",
    a: "Yes. You pay once for the level you choose. See the Refund Policy for what is and is not refundable.",
  },
  {
    q: "Can I upgrade later?",
    a: "Yes. Pay for the higher tier from this page, and contact support if you want the difference between tiers worked out.",
  },
];

export default function AccessPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [statuses, setStatuses] = useState<Record<string, MembershipStatus | "none">>({});
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  useEffect(() => {
    Promise.all(TIERS.map((t) => getCommunity(t.slug))).then((results) => {
      const next: Record<string, MembershipStatus | "none"> = {};
      results.forEach((detail, i) => {
        next[TIERS[i].slug] = detail?.membership?.status ?? "none";
      });
      setStatuses(next);
    });
  }, []);

  const statusFor = (slug: string): "member" | "pending" | "none" => {
    const s = statuses[slug];
    if (s === "paid" || s === "approved") return "member";
    if (s === "requested") return "pending";
    return "none";
  };

  const openModal = (tier: (typeof TIERS)[number]) => {
    if (!isAuthenticated) {
      toast({ title: "Sign in required", description: "Create a free account or sign in first. Your membership is tied to your account." });
      router.push("/auth/signin");
      return;
    }
    router.push(`/access/pay?tier=${tier.slug}`);
  };

  return (
    <div className="relative min-h-screen text-white">
      <Navbar />
      <GridBackground />

      <section className="container mx-auto px-6 pt-32 pb-14 text-center max-w-3xl">
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-5">Membership</h1>
        <p className="text-base md:text-lg text-gray-300 leading-relaxed">
          Looking around is free. A membership lets you buy in the marketplace, post in the forum and apply to casting calls and jobs.
        </p>
        <p className="mt-3 text-sm text-gray-500 leading-relaxed">
          Choose a level, pay once, and our team switches your access on after checking the payment.
        </p>
      </section>

      {/* Tiers */}
      <section className="container mx-auto px-6 pb-24 max-w-7xl">
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-8">
          {TIERS.map((tier) => (
            <TierCard key={tier.slug} tier={tier} status={statusFor(tier.slug)} onSelect={() => openModal(tier)} />
          ))}
        </div>
      </section>

      {/* Comparison table */}
      <section className="container mx-auto px-6 pb-24 max-w-4xl">
        <h2 className="text-2xl font-bold text-center mb-10">Compare the levels</h2>
        <div className="rounded-2xl border border-white/10 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-white/[0.03] text-left">
                <th className="p-4 font-bold text-gray-400 uppercase text-[11px] tracking-widest">What you get</th>
                {TIERS.map((t) => (
                  <th key={t.slug} className="p-4 font-bold text-gray-300 text-[11px] tracking-widest text-center">{t.priceLabel.replace(" USD", "")}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {COMPARE.map(([label, ...included]) => (
                <tr key={label}>
                  <td className="p-4 text-gray-300">{label}</td>
                  {included.map((yes, i) => (
                    <td key={TIERS[i].slug} className="p-4 text-center">
                      {typeof yes === "string" ? <span className="font-semibold text-emerald-400">{yes}</span> : yes ? <Check className="w-4 h-4 text-emerald-400 mx-auto" aria-label="Included" /> : <X className="w-4 h-4 text-gray-700 mx-auto" aria-label="Not included" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* FAQ */}
      <section className="container mx-auto px-6 pb-32 max-w-3xl">
        <h2 className="text-2xl font-bold text-center mb-10">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {FAQS.map((faq, i) => (
            <div key={faq.q} className="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full flex items-center justify-between p-5 text-left"
              >
                <span className="font-bold text-sm text-white">{faq.q}</span>
                <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${openFaq === i ? "rotate-180" : ""}`} />
              </button>
              {openFaq === i && (
                <div className="px-5 pb-5 text-sm text-gray-400 leading-relaxed">{faq.a}</div>
              )}
            </div>
          ))}
        </div>
      </section>

      <Footer />
    </div>
  );
}
