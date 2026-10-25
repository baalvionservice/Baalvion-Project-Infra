import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { BadgeCheck, ShieldCheck, Truck, Star } from "lucide-react"
import { StoreCarousel, type StoreSlide } from "@/components/store/StoreCarousel"
import { getMemberListings, getPublicMember } from "@/lib/api/members"

type Props = { params: Promise<{ memberNumber: string; slug?: string[] }>; searchParams: Promise<{ c?: string }> }

// Member profiles are for people already on the platform, not for search engines.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { memberNumber } = await params
  const m = await getPublicMember(memberNumber)
  return { title: m ? `${m.displayName} · ${m.memberNumber}` : "Member not found", robots: { index: false, follow: false } }
}

export default async function MemberProfilePage({ params, searchParams }: Props) {
  const { memberNumber, slug } = await params
  const { c: activeCategory } = await searchParams
  const member = await getPublicMember(memberNumber)
  if (!member) notFound()

  // The member number is the identity; the name in the URL is just readable. Any other name (or
  // none) lands on the canonical address, so old links keep working after someone renames.
  const requested = `/u/${memberNumber}/${(slug ?? []).join("/")}`
  if (requested !== member.profilePath) {
    redirect(member.profilePath)
  }

  const s = member.seller
  const listings = s ? await getMemberListings(memberNumber) : null
  const since = new Date(member.memberSince).toLocaleDateString(undefined, { month: "long", year: "numeric" })
  const items = listings?.status === "ok" ? listings.items : []
  const categories = Array.from(new Set(items.map((l) => l.categorySlug).filter((c): c is string => !!c)))
  const money = (l: { price: number | null; currency: string | null }) => (l.price != null ? `${l.price.toLocaleString(undefined, { minimumFractionDigits: 2 })} ${l.currency ?? ""}`.trim() : "")
  const hrefOf = (l: (typeof items)[number]) => (l.categorySlug ? `/shop/${l.categorySlug}/${l.slug}` : "/shop")
  const shown = activeCategory ? items.filter((l) => l.categorySlug === activeCategory) : items
  const label = (slug: string) => slug.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())
  const store = `Store #${Number(member.memberNumber.replace(/\D/g, ""))}`

  if (!s) {
    return (
      <div className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f] pt-28 pb-32">
        <div className="max-w-3xl mx-auto px-6">
          <h1 className="text-3xl font-semibold tracking-tight">{member.displayName}</h1>
          <p className="font-mono text-sm text-neutral-500 mt-1">{member.memberNumber}</p>
          <p className="mt-6 text-sm text-neutral-600">This member is a buyer. Buyers' ratings are only visible to sellers they have ordered from.</p>
        </div>
      </div>
    )
  }

  const withPhoto = items.filter((l) => l.imageUrl).slice(0, 5)
  const slides: StoreSlide[] = withPhoto.length
    ? withPhoto.map((l) => ({ id: l.id, title: l.name, subtitle: `${store} · ${money(l)}`.replace(/ · $/, ""), href: hrefOf(l), imageUrl: l.imageUrl }))
    : [{ id: "store", title: member.displayName, subtitle: `${store} · ${s.liveListings} live listing${s.liveListings === 1 ? "" : "s"}`, href: member.profilePath }]
  const tiles = categories.map((c) => {
    const inCat = items.filter((l) => l.categorySlug === c)
    return { slug: c, count: inCat.length, imageUrl: inCat.find((l) => l.imageUrl)?.imageUrl ?? null }
  })

  const Card = ({ l }: { l: (typeof items)[number] }) => (
    <Link href={hrefOf(l)} className="group bg-white rounded-2xl overflow-hidden border border-neutral-200 hover:shadow-lg transition-shadow">
      <div className="aspect-square bg-neutral-100 flex items-center justify-center overflow-hidden">
        {l.imageUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={l.imageUrl} alt={l.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" /> : <span className="text-xs text-neutral-400">No photo</span>}
      </div>
      <div className="p-4">
        {l.categorySlug && <p className="text-[11px] uppercase tracking-wider text-neutral-500">{label(l.categorySlug)}</p>}
        <p className="font-medium leading-snug mt-1 line-clamp-2">{l.name}</p>
        {l.price != null && <p className="mt-2 text-lg font-semibold">{money(l)}</p>}
        <p className="mt-1 text-[11px] text-neutral-500">Sold by {member.displayName} · {store}</p>
      </div>
    </Link>
  )
  const Row = ({ title, list, seeAll }: { title: string; list: typeof items; seeAll?: string }) => (
    <section className="mt-12">
      <div className="flex items-end justify-between mb-4">
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        {seeAll && <Link href={seeAll} className="text-sm text-neutral-600 hover:underline">See all</Link>}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">{list.map((l) => <Card key={l.id} l={l} />)}</div>
    </section>
  )

  return (
    <div className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f] pt-24 pb-24">
      <main className="max-w-6xl mx-auto px-6">
        {listings?.status === "ok" ? (
          <>
            <StoreCarousel slides={slides} />
            <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-neutral-600">
              <span className="font-semibold text-[#1d1d1f]">{member.displayName} · {store}</span>
              <span className="inline-flex items-center gap-1.5"><BadgeCheck className="w-4 h-4" /> Approved seller</span>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" /> Moderated listings</span>
              <span className="inline-flex items-center gap-1.5"><Truck className="w-4 h-4" /> Tracked fulfilment</span>
              <span className="inline-flex items-center gap-1.5"><Star className="w-4 h-4" /> {s.rating.count ? `${s.rating.average?.toFixed(1)} (${s.rating.count})` : "New seller"} · {s.completedSales} delivered</span>
            </p>

            {tiles.length > 0 && (
              <nav className="mt-10 flex gap-4 overflow-x-auto pb-2" aria-label="Categories">
                {tiles.map((t) => (
                  <Link key={t.slug} href={activeCategory === t.slug ? member.profilePath : `${member.profilePath}?c=${t.slug}`}
                    className={`shrink-0 w-44 rounded-2xl bg-white border overflow-hidden hover:shadow-md transition-shadow ${activeCategory === t.slug ? "border-[#1d1d1f]" : "border-neutral-200"}`}>
                    <div className="h-28 bg-neutral-100 overflow-hidden">{t.imageUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={t.imageUrl} alt="" className="w-full h-full object-cover" /> : null}</div>
                    <div className="p-3"><p className="font-medium text-sm">{label(t.slug)}</p><p className="text-xs text-neutral-500">{t.count} listing{t.count === 1 ? "" : "s"}</p></div>
                  </Link>
                ))}
              </nav>
            )}

            {items.length === 0 ? (
              <p className="py-24 text-center text-neutral-500">No listings in this store yet.</p>
            ) : activeCategory ? (
              <Row title={label(activeCategory)} list={shown} seeAll={member.profilePath} />
            ) : (
              <>
                <Row title="New arrivals" list={items.slice(0, 8)} />
                {tiles.length > 1 && tiles.map((t) => <Row key={t.slug} title={label(t.slug)} list={items.filter((l) => l.categorySlug === t.slug).slice(0, 4)} seeAll={`${member.profilePath}?c=${t.slug}`} />)}
              </>
            )}
          </>
        ) : (
          <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center space-y-3">
            <h1 className="text-2xl font-semibold">{member.displayName} · {store}</h1>
            <p className="text-neutral-600">Listings can't be shown right now. Please try again in a moment.</p>
          </div>
        )}
      </main>
    </div>
  )
}
