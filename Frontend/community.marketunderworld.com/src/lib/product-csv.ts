// Reads the seller's product spreadsheet (CSV). Rows with the same name are one product; each row
// with a size or a colour is one choice a buyer can make.
import { cells } from "@/lib/channel-csv"

const COLUMNS = ["Name", "Category", "Price", "Stock", "Short description", "Description", "Size", "Colour", "Photos"] as const
export const MAX_PRODUCTS = 50
export const productTemplate = () => `\uFEFF${COLUMNS.join(",")}\r\n`

export interface SheetProduct {
  name: string
  category: string
  price: number
  stock: number
  shortDescription: string
  description: string
  options: { size: string; colour: string; stock: number; price: number | null }[]
  photos: string[]
  problem: string
}

export function readProductCsv(text: string): SheetProduct[] {
  const clean = text.replace(/^\uFEFF/, "")
  const first = clean.split("\n", 1)[0]
  const [head = [], ...body] = cells(clean, first.includes(";") && !first.includes(",") ? ";" : ",")
  const names = head.map((h) => h.trim().toLowerCase())
  const missing = COLUMNS.filter((c) => !names.includes(c.toLowerCase()))
  if (missing.length) throw new Error(`These columns are missing: ${missing.join(", ")}. Download the template and use its first row.`)
  const rows = body.filter((r) => r.some((v) => v.trim()))
  if (!rows.length) throw new Error("The file has no products under the first row.")

  const byName = new Map<string, SheetProduct>()
  for (const r of rows) {
    const get = (c: (typeof COLUMNS)[number]) => (r[names.indexOf(c.toLowerCase())] ?? "").trim()
    const figure = (v: string) => Number(v.replace(/[,\s$]|usd/gi, ""))
    const name = get("Name")
    const key = name.toLowerCase()
    let p = byName.get(key)
    if (!p) {
      p = { name, category: get("Category"), price: figure(get("Price")), stock: 0, shortDescription: get("Short description"), description: get("Description"), options: [], photos: [], problem: "" }
      byName.set(key, p)
      if (!name) p.problem = "A row has no product name."
      else if (!(p.price > 0)) p.problem = "Enter a price in dollars."
      else if (!p.category) p.problem = "Enter a category."
    }
    p.photos.push(...get("Photos").split(";").map((f) => f.trim()).filter(Boolean))
    const size = get("Size"), colour = get("Colour")
    const stock = get("Stock") ? figure(get("Stock")) : NaN
    if (!Number.isInteger(stock) || stock < 0) p.problem ||= "Enter the stock as a whole number."
    else if (size || colour) {
      const own = get("Price") ? figure(get("Price")) : p.price
      if (p.options.some((o) => o.size.toLowerCase() === size.toLowerCase() && o.colour.toLowerCase() === colour.toLowerCase())) p.problem ||= "The same size and colour is in two rows."
      p.options.push({ size, colour, stock, price: own > 0 && own !== p.price ? own : null })
      p.stock += stock
    } else p.stock += stock
  }
  const list = [...byName.values()]
  if (list.length > MAX_PRODUCTS) throw new Error(`Upload up to ${MAX_PRODUCTS} products at a time.`)
  return list
}
