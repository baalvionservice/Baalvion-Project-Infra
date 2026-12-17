"use client"

import { useEffect, useState } from "react";
import Link from "next/link";
import { Gift } from "lucide-react";
import { GiftCardTile } from "@/components/giftcards/giftcard-tile";
import { GiftCardCheckoutModal } from "@/components/giftcards/giftcard-checkout-modal";
import { getCatalog, type GiftCardBrand } from "@/lib/api/giftcards";

// Only cards the gift-card service can really sell are listed, with the same checkout as the marketplace.
export default function GiftCardsPage() {
  const [brands, setBrands] = useState<GiftCardBrand[] | null>(null);
  const [selected, setSelected] = useState<GiftCardBrand | null>(null);

  useEffect(() => { getCatalog().then(setBrands); }, []);

  return (
    <div className="min-h-screen bg-[#0A0A0F] text-white px-6 pt-32 pb-24">
      <div className="max-w-5xl mx-auto space-y-10">
        <header className="space-y-3">
          <h1 className="text-4xl font-bold tracking-tight">Gift cards</h1>
          <p className="text-gray-400 max-w-2xl">
            Store gift cards from other brands. Cards you have bought, and their codes, are under{" "}
            <Link href="/my-cards" className="underline text-white">My cards</Link>.
          </p>
        </header>

        {brands === null ? (
          <p role="status" className="text-gray-500">Loading gift cards…</p>
        ) : brands.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-12 text-center space-y-3">
            <Gift className="w-8 h-8 mx-auto text-gray-600" />
            <p className="text-gray-300">No gift cards are on sale yet.</p>
            <Link href="/marketplace" className="underline text-sm text-gray-400">Browse the marketplace</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {brands.map((brand) => <GiftCardTile key={brand.slug} brand={brand} onSelect={() => setSelected(brand)} />)}
          </div>
        )}
      </div>

      <GiftCardCheckoutModal brand={selected} open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }} />
    </div>
  );
}
