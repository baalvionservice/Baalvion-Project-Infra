"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ArrowRight, Store, Youtube } from "lucide-react"
import { NexusCard } from "@/components/ui/nexus-card"
import { channelMarket, type Listing, type Seller } from "@/lib/api/channel-market"

const link = "inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-sm font-semibold hover:border-red-500/60"
const SELLER_STATE: Record<Seller["status"], string> = { pending: "Your store is waiting for approval.", verified: "", rejected: "Your store was not approved. Open the seller panel to see why.", suspended: "Your store is suspended." }

// Buying and selling channels, from the dashboard. A figure is shown only when it was actually read.
export function ChannelsBox() {
  const [seller, setSeller] = useState<Seller | null>(null)
  const [listings, setListings] = useState<Listing[] | null>(null)
  const [interested, setInterested] = useState<number | null>(null)
  const [mine, setMine] = useState<number | null>(null)

  useEffect(() => {
    channelMarket.buyerRequests().then((r) => setMine(r.length)).catch(() => {})
    channelMarket.me().then(({ seller: found }) => {
      setSeller(found)
      if (!found) return
      channelMarket.myListings().then(setListings).catch(() => {})
      channelMarket.myRequests().then((r) => setInterested(r.length)).catch(() => {})
    }).catch(() => {})
  }, [])

  const live = listings?.filter((l) => l.status === "approved").length
  const needShots = listings?.filter((l) => l.status === "pending" && !(l.proofIds ?? []).length).length

  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">Channels</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <NexusCard className="space-y-3 border-white/5 bg-white/[0.02] p-5">
          <div className="flex items-center gap-2 font-bold text-white"><Youtube className="h-5 w-5 text-red-400" /> Buy a channel</div>
          <p className="text-sm text-gray-400">{mine ? `You have asked to buy ${mine} ${mine === 1 ? "channel" : "channels"}.` : "YouTube channels and social accounts listed by approved creators."}</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/channels" className={link}>Browse channels <ArrowRight className="h-3.5 w-3.5" /></Link>
            <Link href="/channels/orders" className={link}>My requests and purchases <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
        </NexusCard>
        <NexusCard className="space-y-3 border-white/5 bg-white/[0.02] p-5">
          <div className="flex items-center gap-2 font-bold text-white"><Store className="h-5 w-5 text-red-400" /> Sell your channel</div>
          {!seller && <p className="text-sm text-gray-400">Set up your store, add your channel and upload screenshots. We review it before buyers see it.</p>}
          {seller && seller.status !== "verified" && <p className="text-sm text-amber-300">{SELLER_STATE[seller.status]}</p>}
          {seller?.status === "verified" && listings && (
            <p className="text-sm text-gray-300">
              {live} live · {listings.length} in total{needShots ? ` · ${needShots} need screenshots` : ""}{interested ? ` · ${interested} ${interested === 1 ? "buyer" : "buyers"} interested` : ""}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Link href="/channels/sell" className={link}>{seller ? "Open seller panel" : "Start selling a channel"} <ArrowRight className="h-3.5 w-3.5" /></Link>
            {seller?.status === "verified" && <Link href={`/channels/${seller.handle}`} className={link}>My store <ArrowRight className="h-3.5 w-3.5" /></Link>}
          </div>
        </NexusCard>
      </div>
    </section>
  )
}
