import type { Metadata } from "next";
import Link from "next/link";
import { ListingCard } from "@/components/channels/listing-card";
import { CATEGORIES, channelMarket, type Listing } from "@/lib/api/channel-market";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Creator channels and pages for sale | Hell Road",
  description: "Browse YouTube, Instagram, Facebook and TikTok accounts listed by identity-verified creators, with niche, audience and 3 months of figures.",
  alternates: { canonical: "https://community.marketunderworld.com/channels" },
};

type Props = { searchParams: Promise<{ category?: string; minSubscribers?: string }> };

export default async function ChannelsPage({ searchParams }: Props) {
  const { category = "", minSubscribers = "" } = await searchParams;
  const query = new URLSearchParams({ ...(category && { category }), ...(minSubscribers && { minSubscribers }) }).toString();
  let listings: Listing[] | null = null;
  try {
    listings = (await channelMarket.listings(query ? `?${query}` : "")).items;
  } catch {
    listings = null;
  }
  return (
    <main className="min-h-screen bg-[#050508] px-4 py-24 text-gray-200">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-3xl font-black text-white">Creator channels for sale</h1>
        <p className="mt-2 max-w-2xl text-gray-400">
          Every seller has passed identity verification and every listing is reviewed by Hell Road before it appears here.
        </p>
        <Link href="/channels/sell" className="mt-4 inline-block rounded-lg bg-green-500 px-4 py-2 font-bold text-black">Sell your channel</Link>
        <Link href="/channels/terms" className="ml-4 text-sm underline">Seller and buyer terms</Link>
        <Link href="/channels/orders" className="ml-4 text-sm underline">My purchases and sales</Link>
        <form method="get" className="mt-8 flex flex-wrap items-end gap-3 text-sm">
          <label className="text-gray-400">Category
            <select name="category" defaultValue={category} className="ml-2 rounded-lg border border-white/10 bg-black p-2 text-white">
              <option value="">All</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-gray-400">Audience
            <select name="minSubscribers" defaultValue={minSubscribers} className="ml-2 rounded-lg border border-white/10 bg-black p-2 text-white">
              <option value="">Any size</option>
              <option value="1000">1,000 or more</option>
              <option value="10000">10,000 or more</option>
              <option value="100000">1,00,000 or more</option>
              <option value="1000000">10,00,000 or more</option>
            </select>
          </label>
          <button className="rounded-lg border border-green-500/50 px-4 py-2 font-bold text-green-400">Filter</button>
        </form>
        {listings === null && <p role="alert" className="mt-10 text-red-400">Listings could not be loaded. Please try again.</p>}
        {listings?.length === 0 && <p className="mt-10 text-gray-500">{query ? "No channels match these filters." : "No channels are listed yet."}</p>}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings?.map((l) => <ListingCard key={l.id} listing={l} />)}
        </div>
      </div>
    </main>
  );
}
