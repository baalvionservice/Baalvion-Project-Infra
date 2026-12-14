import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyButton } from "@/components/channels/buy-button";
import { BuyNow } from "@/components/channels/buy-now";
import { ApiError, audienceWord, channelMarket, count, money, platformName } from "@/lib/api/channel-market";

type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  try {
    return await channelMarket.listing(id);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const l = await load(id);
  return {
    title: `${l.title}: ${l.niche} ${platformName(l.platform)} account for sale | Hell Road`,
    description: `${count(l.subscribers)} ${audienceWord(l.platform)}, ${count(l.views90d)} views in the last 3 months. Price ${money(l.price, l.currency)}.`,
    alternates: { canonical: `https://community.marketunderworld.com/channels/listing/${l.id}` },
  };
}

export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  const l = await load(id);
  const figures: [string, string][] = [
    [l.platform === "youtube" ? "Subscribers" : "Followers", count(l.subscribers)],
    [l.platform === "youtube" ? "Videos" : "Posts", count(l.videos)],
    ["Views, last 3 months", count(l.views90d)],
    ...(l.watchHours90d > 0 ? [["Watch hours, last 3 months", count(l.watchHours90d)] as [string, string]] : []),
    [l.platform === "youtube" ? "Subscribers gained, last 3 months" : "Followers gained, last 3 months", count(l.subscribersGained90d)],
    ["Earnings, last 3 months", money(l.revenue90d, l.currency)],
    ["Monetised", l.monetised ? "Yes" : "No"],
    ["Language", l.language],
  ];
  return (
    <main className="min-h-screen bg-[#050508] px-4 py-24 text-gray-200">
      <div className="mx-auto max-w-3xl space-y-6">
        {l.seller && <Link href={`/channels/${l.seller.handle}`} className="text-sm text-gray-500">← {l.seller.displayName}</Link>}
        <div>
          <h1 className="text-3xl font-black text-white">{l.title}</h1>
          <p className="mt-1 text-gray-400">{platformName(l.platform)} · {l.category} · {l.niche}</p>
          <a href={l.channelUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-sm text-green-400 underline">{l.channelUrl}</a>
        </div>
        <p className="rounded-lg border border-yellow-500/30 bg-yellow-500/5 p-3 text-sm text-yellow-200">
          {l.statsChecked
            ? "Hell Road staff compared these figures with screenshots supplied by the seller."
            : "These figures are reported by the seller and have not been checked."}
        </p>
        <dl className="grid grid-cols-2 gap-3">
          {figures.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-white/10 p-3">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className="text-lg font-bold text-white">{value}</dd>
            </div>
          ))}
        </dl>
        {l.description && <p className="whitespace-pre-line text-gray-300">{l.description}</p>}
        <p className="text-3xl font-black text-green-400">{money(l.price, l.currency)}</p>
        <p className="text-xs text-gray-500">
          {platformName(l.platform)} may restrict or close an account that changes hands.{" "}
          {l.platform === "tiktok" && "TikTok is banned in India. "}
          <Link href="/channels/terms" className="underline">Read the terms</Link> before you ask to buy.
        </p>
        {l.buyNow && <BuyNow listingId={l.id} price={money(l.price, l.currency)} />}
        <BuyButton listingId={l.id} />
      </div>
    </main>
  );
}
