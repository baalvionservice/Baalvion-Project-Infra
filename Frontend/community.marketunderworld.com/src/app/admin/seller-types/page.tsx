"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { CalendarDays, GraduationCap, MonitorPlay, Package, type LucideIcon } from "lucide-react"
import { sellerTypesAdmin, type SellerType, type SellerTypeRow } from "@/lib/api/seller-types"

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong")
const box = "rounded-xl border border-white/10 bg-white/[0.03] p-5"
const input = "w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
const button = "rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-600 disabled:opacity-50"

// What each kind of seller is, where people apply, and where staff review them.
const INFO: Record<SellerType, { icon: LucideIcon; how: string; apply: string; review: { href: string; label: string } }> = {
  channels: { icon: MonitorPlay, how: "People set up a store, then list a channel or account for sale. You approve the store, then each listing.", apply: "/channels/sell", review: { href: "/admin/channel-market", label: "Channel marketplace" } },
  products: { icon: Package, how: "People send a seller application. After approval they pay once for each category, then list products.", apply: "/seller/onboarding", review: { href: "/admin/seller-applications", label: "Seller applications" } },
  tickets: { icon: CalendarDays, how: "Members post an event with its poster and ticket link. The events team checks it before it goes live.", apply: "/clubs/events/submit", review: { href: "/admin/clubs/events", label: "Events calendar" } },
  classes: { icon: GraduationCap, how: "People apply with a teacher profile. An admin approves teachers, then they run live sessions.", apply: "/teacher-dashboard", review: { href: "/admin/education/approvals", label: "Teacher approvals" } },
}

function TypeCard({ row, onSaved }: { row: SellerTypeRow; onSaved: (r: SellerTypeRow) => void }) {
  const info = INFO[row.type]
  const [note, setNote] = useState(row.note)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => { setNote(row.note) }, [row.note])

  const save = async (enabled: boolean) => {
    setBusy(true); setError("")
    try { onSaved(await sellerTypesAdmin.set(row.type, { enabled, note: note.trim() || undefined })) } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  const dirty = note.trim() !== row.note.trim()

  return (
    <section className={box}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex gap-3">
          <info.icon className="mt-0.5 h-6 w-6 shrink-0 text-blue-400" aria-hidden />
          <div>
            <h2 className="text-lg font-bold">{row.label}</h2>
            <p className="mt-1 text-sm text-gray-400">{info.how}</p>
          </div>
        </div>
        <button type="button" role="switch" aria-checked={row.enabled} aria-label={`${row.enabled ? "Close" : "Open"} ${row.label} to new sellers`} disabled={busy}
          onClick={() => save(!row.enabled)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${row.enabled ? "bg-emerald-600" : "bg-gray-600"}`}>
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${row.enabled ? "left-[22px]" : "left-0.5"}`} />
        </button>
      </div>
      <p className="mt-3 text-sm">
        <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold uppercase ${row.enabled ? "border-emerald-500/40 text-emerald-300" : "border-amber-500/40 text-amber-300"}`}>{row.enabled ? "Open to new sellers" : "Closed to new sellers"}</span>
        {row.updatedAt && <span className="ml-3 text-xs text-gray-500">Changed {new Date(row.updatedAt).toLocaleString("en-IN")}</span>}
      </p>
      <label className="mt-4 block text-sm">
        <span className="text-gray-300">Message people see while it is closed</span>
        <input className={`${input} mt-1`} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional, e.g. We reopen in January" />
      </label>
      {dirty && <div className="mt-2"><button type="button" disabled={busy} className={button} onClick={() => save(row.enabled)}>Save message</button></div>}
      {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        <Link href={info.review.href} className="text-blue-400 underline">Review: {info.review.label}</Link>
        <Link href={info.apply} className="text-blue-400 underline">See the application page</Link>
      </div>
    </section>
  )
}

export default function SellerTypesPage() {
  const [rows, setRows] = useState<SellerTypeRow[] | null>(null)
  const [error, setError] = useState("")

  const load = useCallback(() => { sellerTypesAdmin.list().then(setRows).catch((e) => setError(message(e))) }, [])
  useEffect(() => { load() }, [load])
  const replace = (r: SellerTypeRow) => setRows((cur) => (cur ? cur.map((x) => (x.type === r.type ? r : x)) : cur))

  return (
    <div className="space-y-6 p-8">
      <div>
        <h1 className="text-3xl font-bold">Seller types</h1>
        <p className="mt-2 max-w-3xl text-gray-500">Choose which kinds of seller can apply. Turning one off closes it to <strong>new</strong> sellers only: the application page says it is closed and the server refuses new applications. Sellers who are already approved keep working. It takes effect within a few seconds.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!rows && !error && <p className="text-sm text-gray-400">Loading…</p>}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">{rows?.map((r) => <TypeCard key={r.type} row={r} onSaved={replace} />)}</div>
    </div>
  )
}
