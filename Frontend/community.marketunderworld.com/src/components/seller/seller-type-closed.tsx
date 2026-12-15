"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Lock } from "lucide-react"
import { getSellerTypes, type SellerType, type SellerTypeStatus } from "@/lib/api/seller-types"

/** Whether this kind of seller is taking new applications. Open until the answer arrives, so a slow answer never hides a form. */
export function useSellerType(type: SellerType): SellerTypeStatus & { loading: boolean } {
  const [state, setState] = useState<SellerTypeStatus & { loading: boolean }>({ open: true, note: "", loading: true })
  useEffect(() => {
    let live = true
    getSellerTypes().then((all) => { if (live) setState({ ...all[type], loading: false }) })
    return () => { live = false }
  }, [type])
  return state
}

/** Shown in place of an application form while that kind of seller is closed. */
export function SellerTypeClosed({ what, note }: { what: string; note: string }) {
  return (
    <div role="status" className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 text-center">
      <Lock className="mx-auto h-8 w-8 text-amber-400" aria-hidden />
      <h2 className="mt-3 text-lg font-bold text-white">Not taking new sellers right now</h2>
      <p className="mt-2 text-sm text-gray-300">{note || `Applications to sell ${what} are closed for the moment. Please check back later.`}</p>
      <div className="mt-4 flex justify-center gap-3 text-sm">
        <Link href="/sell" className="rounded-lg border border-white/15 px-4 py-2 text-gray-200 hover:border-white/30">See other ways to sell</Link>
        <Link href="/support" className="rounded-lg border border-white/15 px-4 py-2 text-gray-200 hover:border-white/30">Ask the team</Link>
      </div>
    </div>
  )
}
