import type { Metadata } from "next";
import Link from "next/link";
import { ListingCard } from "@/components/channels/listing-card";
import { CATEGORIES, PLATFORM_NAMES, channelMarket, type Listing } from "@/lib/api/channel-market";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Creator channels and pages for sale | Hell Road",
  description: "Browse YouTube, Instagram, Facebook and TikTok accounts listed by approved creators, with niche, audience and 3 months of figures.",
  alternates: { canonical: "https://community.marketunderworld.com/channels" },
};

const PAGE = 48;

type Props = { searchParams: Promise<{ category?: string; minSubscribers?: string; platform?: string; maxPrice?: string; sort?: string; page?: string }> };
const SELECT = "ml-2 rounded-lg border border-white/10 bg-black p-2 text-white";

export default async function ChannelsPage({ searchParams }: Props) {
  const { category = "", minSubscribers = "", platform = "", maxPrice = "", sort = "", page = "1" } = await searchParams;
  const filters = { ...(category && { category }), ...(minSubscribers && { minSubscribers }), ...(platform && { platform }), ...(maxPrice && { maxPrice }), ...(sort && { sort }) };
  const query = new URLSearchParams(filters).toString();
  const current = Math.max(1, Math.floor(Number(page)) || 1);
  const pageHref = (n: number) => `/channels?${new URLSearchParams({ ...filters, page: String(n) })}`;
  let listings: Listing[] | null = null;
  let total = 0;
  try {
    const found = await channelMarket.listings(`?${new URLSearchParams({ ...filters, limit: String(PAGE), offset: String((current - 1) * PAGE) })}`);
    listings = found.items;
    total = found.total;
  } catch {
    listings = null;
  }
  return (
    <main className="min-h-screen bg-[#050508] px-4 py-24 text-gray-200">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-3xl font-black text-white">Creator channels for sale</h1>
        <p className="mt-2 max-w-2xl text-gray-400">
          Every seller and every listing is reviewed by Hell Road before it appears here.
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
          <label className="text-gray-400">Platform
            <select name="platform" defaultValue={platform} className={SELECT}>
              <option value="">All</option>
              {Object.entries(PLATFORM_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <label className="text-gray-400">Price
            <select name="maxPrice" defaultValue={maxPrice} className={SELECT}>
              <option value="">Any</option>
              <option value="5000">Up to ₹5,000</option>
              <option value="25000">Up to ₹25,000</option>
              <option value="100000">Up to ₹1,00,000</option>
              <option value="500000">Up to ₹5,00,000</option>
            </select>
          </label>
          <label className="text-gray-400">Sort
            <select name="sort" defaultValue={sort} className={SELECT}>
              <option value="">Newest</option>
              <option value="price_low">Lowest price</option>
              <option value="price_high">Highest price</option>
              <option value="audience">Largest audience</option>
            </select>
          </label>
          <button className="rounded-lg border border-green-500/50 px-4 py-2 font-bold text-green-400">Filter</button>
          {query && <Link href="/channels" className="py-2 underline">Clear</Link>}
        </form>
        {listings === null && <p role="alert" className="mt-10 text-red-400">Listings could not be loaded. Please try again.</p>}
        {listings?.length === 0 && <p className="mt-10 text-gray-500">{query ? "No channels match these filters." : "No channels are listed yet."}</p>}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings?.map((l) => <ListingCard key={l.id} listing={l} />)}
        </div>
        {total > PAGE && (
          <nav aria-label="Result pages" className="mt-8 flex items-center justify-center gap-4 text-sm">
            {current > 1 && <Link href={pageHref(current - 1)} className="underline">Previous</Link>}
            <span>Page {current} of {Math.ceil(total / PAGE)}</span>
            {current * PAGE < total && <Link href={pageHref(current + 1)} className="underline">Next</Link>}
          </nav>
        )}
      </div>
    </main>
  );
}
