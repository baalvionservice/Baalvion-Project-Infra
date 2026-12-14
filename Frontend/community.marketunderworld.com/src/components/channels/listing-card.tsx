import Link from "next/link";
import { audienceWord, count, money, platformName, type Listing } from "@/lib/api/channel-market";

export function ListingCard({ listing }: { listing: Listing }) {
  return (
    <Link href={`/channels/listing/${listing.id}`} className="block rounded-xl border border-white/10 bg-white/[0.03] p-5 hover:border-green-500/50">
      <div className="flex justify-between gap-2 text-xs uppercase text-gray-400">
        <span>{platformName(listing.platform)} · {listing.category} · {listing.niche}</span>
        <span>{listing.status === "sold" ? "Sold" : listing.language}</span>
      </div>
      <h2 className="mt-2 text-lg font-bold text-white">{listing.title}</h2>
      <p className="mt-1 text-sm text-gray-400">{count(listing.subscribers)} {audienceWord(listing.platform)} · {count(listing.views90d)} views in 3 months</p>
      <p className="mt-3 text-xl font-black text-green-400">{money(listing.price, listing.currency)}</p>
      {listing.seller && <p className="mt-2 text-xs text-gray-500">Verified seller: {listing.seller.displayName}</p>}
    </Link>
  );
}
