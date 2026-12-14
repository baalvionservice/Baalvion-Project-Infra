import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingCard } from "@/components/channels/listing-card";
import { ApiError, channelMarket } from "@/lib/api/channel-market";

type Props = { params: Promise<{ handle: string }> };

async function load(handle: string) {
  try {
    return await channelMarket.store(handle);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const { seller } = await load(handle);
  return {
    title: `${seller.displayName}: channels for sale | Hell Road`,
    description: `Channels listed by ${seller.displayName}, an approved seller on Hell Road.`,
    alternates: { canonical: `https://community.marketunderworld.com/channels/${seller.handle}` },
  };
}

export default async function StorePage({ params }: Props) {
  const { handle } = await params;
  const { seller, listings } = await load(handle);
  return (
    <main className="min-h-screen bg-[#050508] px-4 py-24 text-gray-200">
      <div className="mx-auto max-w-5xl">
        <Link href="/channels" className="text-sm text-gray-500">← All channels</Link>
        <h1 className="mt-3 text-3xl font-black text-white">{seller.displayName}</h1>
        <p className="mt-2 text-sm text-green-400">
          {seller.identityVerified ? "✔ ID verified seller" : "Approved seller · identity not verified"} · {seller.country}
          {seller.certificateNo && (
            <> · <Link className="underline" href={`/channels/certificate/${seller.certificateNo}`}>Certificate {seller.certificateNo}</Link></>
          )}
        </p>
        {seller.about && <p className="mt-3 max-w-2xl text-gray-400">{seller.about}</p>}
        {listings.length === 0 && <p className="mt-10 text-gray-500">No channels are listed right now.</p>}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => <ListingCard key={l.id} listing={l} />)}
        </div>
      </div>
    </main>
  );
}
