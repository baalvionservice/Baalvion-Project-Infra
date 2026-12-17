"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/context/auth-context"
import {
  listMyStores, listStoreCategories, createStoreProduct, updateStoreProduct, updateStoreProductPricing, saveProductOptions, uploadProductMedia,
  type CommerceCategory,
} from "@/lib/api/commerce-admin"
import { pickMarketStore } from "@/lib/seller-store"
import { listingReadiness } from "@/lib/seller-listing"
import { MAX_PRODUCTS, productTemplate, readProductCsv, type SheetProduct } from "@/lib/product-csv"

const slugify = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
type Result = { name: string; ok: boolean; note: string; id?: string }

// Many products from one spreadsheet, with their photos picked in the same step.
export default function BulkProductsPage() {
  const router = useRouter()
  const { isAuthenticated, isLoading } = useAuth()
  const [storeId, setStoreId] = useState<string | null>(null)
  const [categories, setCategories] = useState<CommerceCategory[]>([])
  const [products, setProducts] = useState<SheetProduct[]>([])
  const [photos, setPhotos] = useState<File[]>([])
  const [publish, setPublish] = useState(true)
  const [error, setError] = useState("")
  const [progress, setProgress] = useState("")
  const [results, setResults] = useState<Result[]>([])

  useEffect(() => {
    if (isLoading) return
    if (!isAuthenticated) { router.push("/auth/signin?redirect=" + encodeURIComponent("/seller/listings/bulk")); return }
    listMyStores().then(async (stores) => {
      const s = pickMarketStore(stores)
      setStoreId(s?.id ?? "")
      if (!s) return
      const tree = await listStoreCategories(s.id)
      const flat: CommerceCategory[] = []
      const walk = (n: CommerceCategory[]) => n.forEach((c) => { flat.push(c); if (c.children?.length) walk(c.children) })
      walk(tree)
      setCategories(flat)
    }).catch((e) => setError(e instanceof Error ? e.message : "Could not load your store."))
  }, [isAuthenticated, isLoading, router])

  const categoryOf = (p: SheetProduct) => categories.find((c) => c.name.toLowerCase() === p.category.toLowerCase() || c.slug === p.category.toLowerCase())
  const photosOf = (p: SheetProduct) => p.photos.map((n) => photos.find((f) => f.name.toLowerCase() === n.toLowerCase()))
  const problemOf = (p: SheetProduct) => p.problem || (!categoryOf(p) ? `"${p.category}" is not a category you can sell in.` : "")
    || (photosOf(p).some((f) => !f) ? `Choose these photos too: ${p.photos.filter((_, i) => !photosOf(p)[i]).join(", ")}` : "")

  const readFile = async (file: File) => {
    setError(""); setResults([])
    try { setProducts(readProductCsv(await file.text())) } catch (e) { setProducts([]); setError(e instanceof Error ? e.message : "Could not read that file.") }
  }

  const download = () => {
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([productTemplate()], { type: "text/csv" }))
    a.download = "hell-road-products.csv"
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const upload = async () => {
    if (!storeId) return
    const done: Result[] = []
    const todo = products.filter((p) => !problemOf(p))
    for (let i = 0; i < todo.length; i += 1) {
      const p = todo[i]
      setProgress(`Adding ${i + 1} of ${todo.length}: ${p.name}`)
      let id: string | undefined
      try {
        const categoryId = categoryOf(p)!.id
        const made = await createStoreProduct(storeId, { name: p.name, categoryId })
        id = made.id
        await updateStoreProduct(storeId, id, { name: p.name, slug: slugify(p.name) || undefined, shortDescription: p.shortDescription || undefined, description: p.description || undefined, categoryId, stockQuantity: p.stock })
          // Two products with one name cannot share a web address; the second keeps the automatic one.
          .catch(() => updateStoreProduct(storeId, id!, { name: p.name, shortDescription: p.shortDescription || undefined, description: p.description || undefined, categoryId, stockQuantity: p.stock }))
        await updateStoreProductPricing(storeId, id, { price: p.price, currencyCode: "USD" })
        if (p.options.length) await saveProductOptions(storeId, id, p.options)
        const files = photosOf(p) as File[]
        for (let j = 0; j < files.length; j += 1) await uploadProductMedia(storeId, id, files[j], { isFeatured: j === 0 })
        const ready = listingReadiness({ name: p.name, categoryId, shortDescription: p.shortDescription, price: p.price, photos: files.length })
        let note = ready.ready ? "Saved as a draft." : `Saved as a draft. Still needed to publish: ${ready.missing.join(", ")}.`
        if (publish && ready.ready) {
          const res = await fetch(`/api/commerce-proxy/stores/${storeId}/products/${id}/publish`, { method: "POST", credentials: "include" })
          const body = await res.json().catch(() => ({}))
          note = res.ok ? (body?.data?.status === "published" ? "Live in the marketplace." : "Sent for review.") : `Saved as a draft. ${body?.error?.message || "Could not publish."}`
        }
        done.push({ name: p.name, ok: true, note, id })
      } catch (e) {
        done.push({ name: p.name, ok: false, note: `${e instanceof Error ? e.message : "Failed."}${id ? " A draft was saved; open it to finish." : ""}`, id })
      }
      setResults([...done])
    }
    setProducts([]); setPhotos([]); setProgress("")
  }

  if (storeId === null && !error) return <div className="p-10 text-gray-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
  const good = products.filter((p) => !problemOf(p)).length

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-10 space-y-6 text-white">
      <Link href="/seller/listings" className="text-xs text-gray-500 hover:text-white">← My products</Link>
      <h1 className="text-3xl font-bold">Add many products</h1>
      {storeId === "" && <p className="text-amber-300">You need a seller account first. <Link href="/seller/onboarding" className="underline">Become a seller</Link></p>}

      <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 space-y-3">
        <h2 className="font-bold">1. Fill in the spreadsheet</h2>
        <p className="text-sm text-gray-400">One row for each product. For sizes or colours, repeat the product name on one row per choice. In Photos, write the file names, separated by ; (for example shirt-front.jpg; shirt-back.jpg). Up to {MAX_PRODUCTS} products.</p>
        {categories.length > 0 && <p className="text-sm text-gray-400">Your categories: {categories.map((c) => c.name).join(", ")}</p>}
        <button onClick={download} className="h-11 px-4 rounded-lg border border-white/15 text-sm">Download the template</button>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 space-y-4">
        <h2 className="font-bold">2. Choose the file and the photos</h2>
        <label className="block text-sm text-gray-400">Spreadsheet (CSV)<input type="file" accept=".csv,text/csv" className="mt-1 block text-sm" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = "" }} /></label>
        <label className="block text-sm text-gray-400">Photos<input type="file" accept="image/*" multiple className="mt-1 block text-sm" onChange={(e) => setPhotos(Array.from(e.target.files ?? []))} /></label>
        {photos.length > 0 && <p className="text-xs text-gray-500">{photos.length} photo{photos.length === 1 ? "" : "s"} chosen</p>}
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      </section>

      {products.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 space-y-4">
          <h2 className="font-bold">3. Check and add</h2>
          <ul className="space-y-2">{products.map((p, i) => (
            <li key={i} className="rounded-lg border border-white/10 px-3 py-2 text-sm">
              <span className="font-bold">{p.name || "(no name)"}</span> <span className="text-gray-500">· {p.price > 0 ? `${p.price} USD` : "no price"} · {p.stock} in stock{p.options.length ? ` · ${p.options.length} options` : ""}</span>
              {problemOf(p) && <span className="block text-red-400">{problemOf(p)}</span>}
            </li>
          ))}</ul>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Publish the ones that are complete</label>
          <button onClick={upload} disabled={!good || !!progress || !storeId} className="h-12 px-6 rounded-xl bg-cyan-400 text-black font-bold disabled:opacity-40">{progress || `Add ${good} product${good === 1 ? "" : "s"}`}</button>
        </section>
      )}

      {results.length > 0 && (
        <section role="status" className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 space-y-2">
          <h2 className="font-bold">Result</h2>
          {results.map((r, i) => (
            <p key={i} className="text-sm"><span className={r.ok ? "text-emerald-400" : "text-red-400"}>{r.name}:</span> {r.note} {r.id && <Link href={`/seller/listings/${r.id}/edit?storeId=${storeId}`} className="underline text-gray-400">Open</Link>}</p>
          ))}
        </section>
      )}
    </div>
  )
}
