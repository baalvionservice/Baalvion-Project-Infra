"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { adminTickets, dollars, type AdminTicketEvent, type PayMethod, type TicketOrder } from "@/lib/api/tickets"

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong")
const box = "rounded-xl border border-white/10 bg-white/[0.03] p-5"
const input = "rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
const button = "rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-600 disabled:opacity-50"
const quiet = "rounded-lg border border-white/20 px-3 py-1.5 text-xs font-bold text-white hover:border-white/40"

function AddType({ eventId, onDone }: { eventId: string; onDone: (error?: string) => void }) {
  const [name, setName] = useState("")
  const [price, setPrice] = useState("")
  const [quantity, setQuantity] = useState("")
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await adminTickets.addType(eventId, { name: name.trim(), price: Number(price), quantity: Number(quantity) })
      setName(""); setPrice(""); setQuantity("")
      onDone()
    } catch (err) { onDone(message(err)) }
  }
  return (
    <form onSubmit={add} className="mt-3 flex flex-wrap gap-2">
      <input aria-label="Ticket name" placeholder="Name, e.g. Couple entry" value={name} onChange={(e) => setName(e.target.value)} required className={input} />
      <input aria-label="Price in dollars" placeholder="Price $" type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} required className={`${input} w-28`} />
      <input aria-label="How many to sell" placeholder="How many" type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} required className={`${input} w-28`} />
      <button className={button}>Add</button>
    </form>
  )
}

export default function AdminTicketsPage() {
  const [data, setData] = useState<{ methods: PayMethod[]; events: AdminTicketEvent[] } | null>(null)
  const [orders, setOrders] = useState<TicketOrder[]>([])
  const [code, setCode] = useState("")
  const [door, setDoor] = useState<{ ok: boolean; text: string } | null>(null)
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    const [events, list] = await Promise.allSettled([adminTickets.events(), adminTickets.orders()])
    if (events.status === "fulfilled") setData(events.value)
    if (list.status === "fulfilled") setOrders(list.value)
    if (list.status === "rejected") setError(message(list.reason))
  }, [])
  useEffect(() => {
    // A phone camera scanning a ticket opens this page with the code filled in.
    setCode(new URLSearchParams(window.location.search).get("code") ?? "")
    void load()
  }, [load])

  const run = async (work: () => Promise<unknown>) => {
    setError("")
    try { await work() } catch (e) { setError(message(e)) }
    await load()
  }
  const checkIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setDoor(null)
    try {
      const o = await adminTickets.checkIn(code.trim())
      setDoor({ ok: true, text: `Let in: ${o.buyerName}, ${o.quantity} x ${o.type}, ${o.event?.name} (${o.event?.date})` })
      setCode("")
      await load()
    } catch (err) { setDoor({ ok: false, text: message(err) }) }
  }

  const waiting = orders.filter((o) => o.status === "submitted" || o.status === "refund_due")
  const sold = orders.filter((o) => o.status === "paid" || o.status === "used")

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 text-gray-200 sm:p-6">
      <h1 className="text-2xl font-bold text-white">Tickets and passes</h1>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {data && data.methods.length === 0 && <p className="rounded-lg border border-amber-500/40 p-3 text-sm text-amber-300">No way to pay is set up yet, so buyers see that sales are not open.</p>}

      <section className={box}>
        <h2 className="font-bold text-white">Door check-in</h2>
        <form onSubmit={checkIn} className="mt-3 flex flex-wrap gap-2">
          <input aria-label="Ticket code" placeholder="HR-XXXXXXXXXX" value={code} onChange={(e) => setCode(e.target.value)} required className={`${input} font-mono`} />
          <button className={button}>Check in</button>
        </form>
        {door && <p role="status" className={`mt-3 text-sm font-bold ${door.ok ? "text-green-400" : "text-red-400"}`}>{door.text}</p>}
      </section>

      <section className={box}>
        <h2 className="font-bold text-white">Waiting for you ({waiting.length})</h2>
        {waiting.length === 0 && <p className="mt-2 text-sm text-gray-400">Nothing to check.</p>}
        <ul className="mt-3 divide-y divide-white/10">
          {waiting.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-bold text-white">{o.status === "submitted" ? "Check payment" : "Refund the buyer"}: {dollars(o.amount)}</p>
                <p className="text-gray-400">{o.buyerName} · {o.buyerPhone} · {o.event?.name} · {o.quantity} x {o.type}</p>
                <p className="font-mono text-xs text-gray-400">Order {o.code} · UTR {o.upiReference ?? "none"}</p>
              </div>
              <div className="flex gap-2">
                {o.status === "submitted" ? (
                  <>
                    <button onClick={() => window.confirm(`Is ${dollars(o.amount)} in your bank with reference ${o.upiReference}?`) && run(() => adminTickets.decide(o.id, "confirm"))} className={button}>Money received</button>
                    <button onClick={() => window.confirm("Reject: the money did not arrive?") && run(() => adminTickets.decide(o.id, "reject"))} className={quiet}>Not received</button>
                  </>
                ) : (
                  <button onClick={() => window.confirm(`Have you paid ${dollars(o.amount)} back?`) && run(() => adminTickets.decide(o.id, "refunded"))} className={button}>I have refunded</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={box}>
        <h2 className="font-bold text-white">Events and prices</h2>
        <p className="mt-1 text-sm text-gray-400">Add the event first under <Link href="/admin/clubs/events" className="underline">Post an event</Link>, then add its tickets here.</p>
        {data && data.events.length === 0 && <p className="mt-3 text-sm text-gray-400">No upcoming events yet.</p>}
        {data?.events.map((ev) => (
          <div key={ev.id} className="mt-4 rounded-lg border border-white/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-white">{ev.name} <span className="font-normal text-gray-400">· {ev.venue} · {ev.date}{ev.status !== "active" ? ` · ${ev.status}` : ""}</span></p>
              {ev.types.length > 0 && <button onClick={() => window.confirm(`Stop sales for ${ev.name} and refund every order? Use this when the night is cancelled.`) && run(() => adminTickets.cancelSales(ev.id))} className={quiet}>Cancel and refund all</button>}
            </div>
            <ul className="mt-2 space-y-1 text-sm">
              {ev.types.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{t.name} · {dollars(t.price)} · {t.quantity - t.left} of {t.quantity} taken{t.active ? "" : " · off"}</span>
                  <button onClick={() => run(() => adminTickets.updateType(t.id, { active: !t.active }))} className={quiet}>{t.active ? "Stop selling" : "Sell again"}</button>
                </li>
              ))}
            </ul>
            <AddType eventId={ev.id} onDone={(e) => { setError(e ?? ""); void load() }} />
          </div>
        ))}
      </section>

      <section className={box}>
        <h2 className="font-bold text-white">Sold ({sold.length})</h2>
        <ul className="mt-2 space-y-1 text-sm text-gray-300">
          {sold.map((o) => <li key={o.id}>{o.event?.name} · {o.buyerName} · {o.quantity} x {o.type} · {dollars(o.amount)} · <span className="font-mono">{o.code}</span>{o.status === "used" ? " · entered" : ""}</li>)}
        </ul>
      </section>
    </div>
  )
}
