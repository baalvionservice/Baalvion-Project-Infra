import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, GraduationCap, Package, MonitorPlay } from "lucide-react";
import { getSellerTypesOnServer, type SellerType } from "@/lib/api/seller-types";

const URL = "https://community.marketunderworld.com/sell";

export const metadata: Metadata = {
  title: "Sell on Hell Road | Channels, products, events and classes",
  description: "Choose what you want to sell on Hell Road, see what you need and who approves it, and start in one tap.",
  alternates: { canonical: URL },
};

const OPTIONS: { type: SellerType; icon: typeof Package; title: string; need: string; approval: string; start: { href: string; label: string }; panel: { href: string; label: string } | null }[] = [
  {
    type: "channels",
    icon: MonitorPlay,
    title: "YouTube channel or social account",
    need: "Your store name and country, then your channel details and dashboard screenshots. No charge to list.",
    approval: "Hell Road approves your store, then each listing.",
    start: { href: "/channels/sell", label: "Start selling your channel" },
    panel: { href: "/channels/sell", label: "Open your seller panel" },
  },
  {
    type: "products",
    icon: Package,
    title: "Physical products",
    need: "A short application: what you sell, a sample product, shipping and returns. You must be 18 or older. There is a one-time payment for each category you sell in.",
    approval: "An admin reviews your application.",
    start: { href: "/seller/onboarding", label: "Apply to sell products" },
    panel: { href: "/seller/listings", label: "Manage your products" },
  },
  {
    type: "tickets",
    icon: CalendarDays,
    title: "Event tickets",
    need: "Your event's date, poster and ticket link. Your venue must be in our directory.",
    approval: "The events team checks it before it goes live.",
    start: { href: "/clubs/events/submit", label: "Post your event" },
    panel: null,
  },
  {
    type: "classes",
    icon: GraduationCap,
    title: "Classes and live sessions",
    need: "A teacher profile.",
    approval: "An admin approves teachers.",
    start: { href: "/teacher-dashboard", label: "Start teaching" },
    panel: null,
  },
];

export const dynamic = "force-dynamic";

export default async function SellPage() {
  const types = await getSellerTypesOnServer();
  return (
    <main className="min-h-screen bg-[#0B0C0F] px-4 pb-24 pt-28 text-gray-200">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-3xl font-bold text-white">Sell on Hell Road</h1>
        <p className="mt-2 text-gray-400">What do you want to sell? Pick one. You need a free account to start.</p>
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {OPTIONS.map((o) => (
            <li key={o.title} className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <o.icon className="h-7 w-7 text-red-400" aria-hidden />
              <h2 className="mt-3 text-lg font-bold text-white">{o.title}</h2>
              <p className="mt-2 text-sm text-gray-300"><span className="font-semibold text-white">What you need: </span>{o.need}</p>
              <p className="mt-2 text-sm text-gray-400">{o.approval}</p>
              <div className="mt-auto flex flex-wrap items-center gap-4 pt-5">
                {types[o.type].open
                  ? <Link href={o.start.href} className="rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700">{o.start.label}</Link>
                  : <span className="text-sm text-amber-300">Not taking new sellers right now{types[o.type].note ? `. ${types[o.type].note}` : "."}</span>}
                {o.panel && <Link href={o.panel.href} className="text-sm text-gray-400 underline">{o.panel.label}</Link>}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-sm text-gray-500">
          Not sure which fits? <Link href="/support" className="underline">Ask the team</Link>. Buying instead? <Link href="/channels" className="underline">See channels for sale</Link>.
        </p>
      </div>
    </main>
  );
}
