import Link from "next/link";
import { audienceWord, count, money, platformName, type Listing } from "@/lib/api/channel-market";

export function ListingCard({ listing }: { listing: Listing }) {
  const sold = listing.status === "sold";
  const box = "block rounded-xl border border-white/10 bg-white/[0.03] p-5";
  const body = (
    <>
      <div className="flex justify-between gap-2 text-xs uppercase text-gray-400">
        <span>{platformName(listing.platform)} · {listing.category} · {listing.niche}</span>
        <span>{listing.status === "sold" ? "Sold" : listing.language}</span>
      </div>
      <h2 className="mt-2 text-lg font-bold text-white">{listing.title}</h2>
      <p className="mt-1 text-sm text-gray-400">{count(listing.subscribers)} {audienceWord(listing.platform)} · {count(listing.views90d)} views in 3 months</p>
      <p className="mt-3 text-xl font-black text-green-400">{money(listing.price, listing.currency)}</p>
      {listing.seller && <p className="mt-2 text-xs text-gray-500">Seller: {listing.seller.displayName}</p>}
    </>
  );
  if (sold) return <div className={`${box} opacity-60`}>{body}</div>;
  return <Link href={`/channels/listing/${listing.id}`} className={`${box} hover:border-green-500/50`}>{body}</Link>;
}
