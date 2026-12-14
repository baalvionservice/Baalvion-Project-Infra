"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useAuth } from "@/context/auth-context"
import { rupees, tickets, type PayMethod, type TicketOrder, type TicketType } from "@/lib/api/tickets"
import { UpiPay, payOnline } from "./pay"

const LABEL: Record<PayMethod, string> = { upi: "UPI QR", razorpay: "Card, UPI or net banking" }

/** Tickets on sale for one event. Shows nothing when the event has none. */
export function TicketBox({ eventId }: { eventId: string }) {
  const { isAuthenticated } = useAuth()
  const path = usePathname()
  const [sale, setSale] = useState<{ methods: PayMethod[]; cancelUntil: string; types: TicketType[] } | null>(null)
  const [typeId, setTypeId] = useState("")
  const [quantity, setQuantity] = useState(1)
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [method, setMethod] = useState<PayMethod>("upi")
  const [order, setOrder] = useState<TicketOrder | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    tickets.forEvent(eventId).then((s) => {
      setSale(s)
      setTypeId(s.types.find((t) => t.left > 0)?.id ?? "")
      if (s.methods[0]) setMethod(s.methods[0])
    }).catch(() => {})
  }, [eventId])

  if (!sale || sale.types.length === 0) return null
  const chosen = sale.types.find((t) => t.id === typeId)

  const buy = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError("")
    try {
      const created = await tickets.buy(typeId, { quantity, name: name.trim(), phone: phone.trim(), method })
      setOrder(created)
      if (created.method === "razorpay") await payOnline(created, () => setOrder({ ...created, status: "paid" }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the order")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="tickets-title" className="mt-8 border-t border-gray-200 pt-6">
      <h2 id="tickets-title" className="text-lg font-bold">Tickets and passes</h2>
      <ul className="mt-3 space-y-1 text-sm">
        {sale.types.map((t) => (
          <li key={t.id} className="flex justify-between gap-4"><span>{t.name}</span><span className="font-semibold">{rupees(t.price)}{t.left === 0 && " · Sold out"}</span></li>
        ))}
      </ul>

      {order ? (
        <div className="mt-5">
          {order.status === "pending" && order.method === "upi" && <UpiPay order={order} onDone={setOrder} />}
          {order.status === "pending" && order.method === "razorpay" && <p className="text-sm">Finish the payment in the window. Your ticket appears under <Link href="/clubs/my-tickets" className="underline">My tickets</Link>.</p>}
          {order.status === "submitted" && <p role="status" className="text-sm">Thank you. We are checking your payment. Your ticket appears under <Link href="/clubs/my-tickets" className="underline">My tickets</Link>.</p>}
          {order.status === "paid" && <p role="status" className="text-sm">Payment received. Your ticket is under <Link href="/clubs/my-tickets" className="underline">My tickets</Link>.</p>}
          {order.status === "refund_due" && <p role="status" className="text-sm">These tickets sold out before your payment reached us. We will refund you.</p>}
          {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        </div>
      ) : sale.methods.length === 0 ? (
        <p className="mt-4 text-sm text-gray-600">Online sales for this event are not open yet.</p>
      ) : !isAuthenticated ? (
        <Link href={`/auth/signin?redirect=${path}`} className="mt-4 inline-block bg-black px-5 py-2.5 text-sm font-bold text-white">Sign in to buy</Link>
      ) : !chosen ? (
        <p className="mt-4 text-sm font-semibold">Sold out.</p>
      ) : (
        <form onSubmit={buy} className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Ticket
            <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className="mt-1 block w-full border border-gray-300 bg-white px-3 py-2 font-normal">
              {sale.types.filter((t) => t.left > 0).map((t) => <option key={t.id} value={t.id}>{t.name} ({rupees(t.price)})</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">How many
            <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="mt-1 block w-full border border-gray-300 bg-white px-3 py-2 font-normal">
              {Array.from({ length: Math.min(10, chosen.left) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Name for the ticket
            <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name" className="mt-1 block w-full border border-gray-300 px-3 py-2 font-normal" />
          </label>
          <label className="text-sm font-semibold">Phone
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required minLength={8} maxLength={20} autoComplete="tel" inputMode="tel" className="mt-1 block w-full border border-gray-300 px-3 py-2 font-normal" />
          </label>
          {sale.methods.length > 1 && (
            <fieldset className="text-sm sm:col-span-2">
              <legend className="font-semibold">Pay with</legend>
              {sale.methods.map((m) => (
                <label key={m} className="mr-5 inline-flex items-center gap-2"><input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />{LABEL[m]}</label>
              ))}
            </fieldset>
          )}
          <p className="text-xs text-gray-600 sm:col-span-2">
            You can cancel for a refund until {new Date(sale.cancelUntil).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} (India time). <Link href="/refund-policy" className="underline">Refund policy</Link>
          </p>
          <button disabled={busy} className="bg-black px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">
            {busy ? "Please wait…" : `Pay ${rupees(chosen.price * quantity)}`}
          </button>
          {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
        </form>
      )}
    </section>
  )
}
