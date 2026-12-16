"use client"

import { useEffect, useState } from "react"
import QRCode from "qrcode"
import { dollars, tickets, type TicketOrder } from "@/lib/api/tickets"

export function Qr({ value, label }: { value: string; label: string }) {
  const [src, setSrc] = useState("")
  useEffect(() => {
    let alive = true
    QRCode.toDataURL(value, { width: 220, margin: 1 }).then((url) => { if (alive) setSrc(url) }).catch(() => {})
    return () => { alive = false }
  }, [value])
  return src ? <img src={src} alt={label} width={220} height={220} className="border border-gray-200 bg-white" /> : <div className="h-[220px] w-[220px] bg-gray-100" />
}

/** UPI step: show the QR with the amount filled in, then take the reference from the buyer's app. */
export function UpiPay({ order, onDone }: { order: TicketOrder; onDone: (o: TicketOrder) => void }) {
  const [reference, setReference] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const upi = order.pay?.upi
  if (!upi) return <p className="text-sm text-gray-600">UPI is not available right now.</p>

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError("")
    try { onDone(await tickets.submitUpi(order.id, reference.trim())) }
    catch (err) { setError(err instanceof Error ? err.message : "Could not send") }
    finally { setBusy(false) }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-700">Pay <strong>{dollars(order.amount)}</strong> to <strong>{upi.name}</strong> ({upi.id}). Order {order.reference}.</p>
      <Qr value={upi.link} label={`UPI QR to pay ${dollars(order.amount)}`} />
      <a href={upi.link} className="inline-block text-sm underline">Open my UPI app</a>
      <form onSubmit={send} className="space-y-2">
        <label className="block text-sm font-semibold">After paying, enter the UPI reference (UTR)
          <input value={reference} onChange={(e) => setReference(e.target.value)} required minLength={8} maxLength={35} className="mt-1 block w-full border border-gray-300 px-3 py-2 text-sm font-normal" />
        </label>
        <button disabled={busy} className="bg-black px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Sending…" : "I have paid"}</button>
      </form>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <p className="text-xs text-gray-500">We check the payment against our bank before your ticket is issued. Tickets appear under My tickets.</p>
    </div>
  )
}

/** Opens Razorpay's own checkout for an order. */
export async function payOnline(order: TicketOrder, onDone: () => void) {
  const details = order.pay?.razorpay
  if (!details) throw new Error("Online payment is not available right now")
  const ready = await new Promise<boolean>((resolve) => {
    if (window.Razorpay) { resolve(true); return }
    const script = document.createElement("script")
    script.src = "https://checkout.razorpay.com/v1/checkout.js"
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
  if (!ready || !window.Razorpay) throw new Error("The payment window could not be loaded")
  new window.Razorpay({
    key: details.keyId, order_id: details.orderId, amount: details.amount, currency: details.currency,
    name: "Hell Road", description: order.event?.name ?? "Tickets",
    handler: async (r: { razorpay_payment_id: string; razorpay_signature: string }) => {
      // The webhook records the payment even if this call fails, so the buyer is never told to pay again.
      try { await tickets.verify(order.id, r.razorpay_payment_id, r.razorpay_signature) } catch { /* shows under My tickets once the webhook arrives */ }
      onDone()
    },
  }).open()
}
