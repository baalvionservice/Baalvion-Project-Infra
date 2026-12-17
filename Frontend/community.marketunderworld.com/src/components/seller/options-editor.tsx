"use client"

import { Plus, X } from "lucide-react"
import type { ProductOptionInput } from "@/lib/api/commerce-admin"

export interface OptionRow { size: string; colour: string; stock: string; price: string }

const field = "h-11 w-full min-w-0 px-3 rounded-lg bg-black/40 border border-white/10 text-sm text-white outline-none focus:border-cyan-500/60"

/** The rows as the server wants them, or a plain sentence about what is wrong. */
export function readOptions(rows: OptionRow[]): { options: ProductOptionInput[] } | { problem: string } {
  const options: ProductOptionInput[] = []
  const seen = new Set<string>()
  for (const r of rows) {
    const size = r.size.trim(), colour = r.colour.trim()
    if (!size && !colour) { if (r.stock.trim() || r.price.trim()) return { problem: "Give each option a size or a colour." }; continue }
    const name = [size, colour].filter(Boolean).join(" / ")
    const stock = Number(r.stock)
    if (!r.stock.trim() || !Number.isInteger(stock) || stock < 0) return { problem: `Enter how many you have of ${name}.` }
    const price = r.price.trim() ? Number(r.price) : null
    if (price !== null && !(price > 0)) return { problem: `The price of ${name} must be more than 0, or left empty.` }
    if (seen.has(name.toLowerCase())) return { problem: `${name} is listed twice.` }
    seen.add(name.toLowerCase())
    options.push({ size, colour, stock, price })
  }
  return { options }
}

export function OptionsEditor({ rows, onChange }: { rows: OptionRow[]; onChange: (rows: OptionRow[]) => void }) {
  const set = (i: number, k: keyof OptionRow, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  return (
    <div className="space-y-3">
      <div>
        <p className="font-bold text-white">Sizes and colours <span className="text-xs font-normal text-gray-500">(optional)</span></p>
        <p className="text-sm text-gray-400">Add one line for each choice a buyer can make. Leave the price empty to use the price above.</p>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] sm:grid-cols-[1fr_1fr_90px_110px_auto] gap-2 rounded-xl border border-white/10 p-2">
          <input aria-label={`Size ${i + 1}`} className={field} placeholder="Size" maxLength={40} value={r.size} onChange={(e) => set(i, "size", e.target.value)} />
          <input aria-label={`Colour ${i + 1}`} className={field} placeholder="Colour" maxLength={40} value={r.colour} onChange={(e) => set(i, "colour", e.target.value)} />
          <button type="button" aria-label={`Remove option ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))} className="h-11 w-11 flex items-center justify-center text-gray-400 hover:text-red-400 sm:order-last"><X className="w-4 h-4" /></button>
          <input aria-label={`Stock ${i + 1}`} className={field} type="number" min={0} inputMode="numeric" placeholder="How many" value={r.stock} onChange={(e) => set(i, "stock", e.target.value)} />
          <input aria-label={`Price ${i + 1}`} className={field} type="number" min={0} step="0.01" inputMode="decimal" placeholder="Price" value={r.price} onChange={(e) => set(i, "price", e.target.value)} />
        </div>
      ))}
      <button type="button" onClick={() => onChange([...rows, { size: "", colour: "", stock: "", price: "" }])} className="h-11 px-4 rounded-lg border border-dashed border-white/20 hover:border-white/40 text-sm flex items-center gap-2"><Plus className="w-4 h-4" /> Add a size or colour</button>
    </div>
  )
}
