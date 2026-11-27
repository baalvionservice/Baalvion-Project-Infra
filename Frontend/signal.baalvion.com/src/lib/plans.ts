import type { PaidPlanSlug } from "./plan-quota";

export interface Plan {
  name: string;
  price: string;
  billingNote: string;
  description: string;
  features: string[];
  highlighted?: boolean;
  cta: string;
  /** Set while a plan cannot be bought yet; remove it and add `slug` once payments work. */
  comingSoon?: boolean;
  /** Present only for paid, self-serve plans — maps to a Stripe Payment Link (see payment-links.ts). */
  slug?: PaidPlanSlug;
}

export const plans: Plan[] = [
  {
    name: "Free",
    price: "$0",
    billingNote: "100 requests/day",
    description: "Explore the API and prototype an integration.",
    features: ["100 requests / day", "News search and article API", "Trending counts"],
    cta: "Start Free",
  },
  {
    name: "Starter",
    price: "$19",
    billingNote: "/month",
    description: "For indie developers and small AI projects.",
    features: ["10,000 requests / month (333 a day)", "Email support"],
    cta: "Coming soon",
    comingSoon: true,
  },
  {
    name: "Growth",
    price: "$79",
    billingNote: "/month",
    description: "For growing startups tracking markets and competitors.",
    features: ["100,000 requests / month (3,333 a day)", "Email support"],
    cta: "Coming soon",
    comingSoon: true,
  },
  {
    name: "Pro",
    price: "$299",
    billingNote: "/month",
    description: "For agencies and analysts running production workloads.",
    features: ["1,000,000 requests / month (33,333 a day)", "Priority support"],
    cta: "Coming soon",
    comingSoon: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    billingNote: "annual contract",
    description: "For larger organisations.",
    features: ["Request limit agreed with you", "Terms agreed with you"],
    cta: "Talk to Sales",
  },
];

export const comparisonFeatures: Array<{ label: string; plans: Record<string, boolean | string> }> = [
  { label: "Requests per day", plans: { Free: "100", Starter: "333", Growth: "3,333", Pro: "33,333", Enterprise: "Custom" } },
  { label: "News search and article API", plans: { Free: true, Starter: true, Growth: true, Pro: true, Enterprise: true } },
  { label: "Trending counts", plans: { Free: true, Starter: true, Growth: true, Pro: true, Enterprise: true } },
];
