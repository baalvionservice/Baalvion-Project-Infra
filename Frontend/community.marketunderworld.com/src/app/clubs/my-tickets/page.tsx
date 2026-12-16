"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Navbar } from "@/components/layout/navbar"
import { Footer } from "@/components/layout/footer"
import { Qr, UpiPay, payOnline } from "@/components/tickets/pay"
import { TicketError, dollars, tickets, type OrderStatus, type TicketOrder } from "@/lib/api/tickets"

const STATUS: Record<OrderStatus, string> = {
  pending: "Waiting for payment", submitted: "Checking your payment", paid: "Ready", used: "Used at the door",
  rejected: "Payment not found", cancelled: "Cancelled", refunding: "Refund in progress", refund_due: "Refund due", refunded: "Refunded",
}

export default function MyTicketsPage() {
  const [orders, setOrders] = useState<TicketOrder[] | null>(null)
  const [signedOut, setSignedOut] = useState(false)
  const [error, setError] = useState("")

  const load = useCallback(() => tickets.mine().then(setOrders).catch((e) => {
    if (e instanceof TicketError && e.status === 401) setSignedOut(true)
    else setError(e instanceof Error ? e.message : "Could not load your tickets")
  }), [])
  useEffect(() => { void load() }, [load])

  const cancel = async (o: TicketOrder) => {
    if (!window.confirm(`Cancel ${o.quantity} x ${o.type}?`)) return
    setError("")
    try { await tickets.cancel(o.id) } catch (e) { setError(e instanceof Error ? e.message : "Could not cancel") }
    await load()
  }

  return (
    <div className="min-h-screen bg-[#f3f4f7] text-[#222]">
      <Navbar />
      <main className="container mx-auto mt-20 max-w-[800px] px-4 py-8">
        <h1 className="text-2xl font-bold">My tickets</h1>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        {signedOut ? (
          <p className="mt-6 bg-white p-6 text-sm"><Link href="/auth/signin?redirect=/clubs/my-tickets" className="underline">Sign in</Link> to see your tickets.</p>
        ) : orders === null ? (
          !error && <p className="mt-6 text-sm text-gray-500">Loading…</p>
        ) : orders.length === 0 ? (
          <p className="mt-6 bg-white p-6 text-sm">You have no tickets yet. <Link href="/clubs/events" className="underline">See events</Link></p>
        ) : (
          <ul className="mt-6 space-y-4">
            {orders.map((o) => (
              <li key={o.id} className="border border-gray-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-bold">{o.event?.name}</h2>
                    <p className="text-sm text-gray-600">{o.event?.date} · {o.event?.venue}{o.event?.city ? `, ${o.event.city}` : ""}</p>
                    <p className="mt-1 text-sm">{o.quantity} x {o.type} · {dollars(o.amount)}</p>
                  </div>
                  <span className="border border-gray-300 px-2 py-1 text-xs font-bold">{STATUS[o.status]}</span>
                </div>
                {o.status === "paid" && o.code && (
                  <div className="mt-4 flex flex-col items-start gap-2">
                    <Qr value={`${window.location.origin}/admin/tickets?code=${o.code}`} label={`Ticket code ${o.code}`} />
                    <p className="font-mono text-lg font-bold">{o.code}</p>
                    <p className="text-xs text-gray-500">Show this at the door. It works once.</p>
                  </div>
                )}
                {o.status === "pending" && o.method === "upi" && <div className="mt-4"><UpiPay order={o} onDone={() => void load()} /></div>}
                {o.status === "pending" && o.method === "razorpay" && o.pay?.razorpay && (
                  <button onClick={() => payOnline(o, () => void load()).catch((e) => setError(e.message))} className="mt-4 bg-black px-5 py-2.5 text-sm font-bold text-white">Pay now</button>
                )}
                {o.cancellable && <button onClick={() => void cancel(o)} className="mt-4 block text-sm text-red-700 underline">Cancel {o.status === "pending" ? "order" : "and get a refund"}</button>}
              </li>
            ))}
          </ul>
        )}
      </main>
      <Footer />
    </div>
  )
}
