"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

export interface StoreSlide { id: string; title: string; subtitle: string; href: string; imageUrl?: string | null }

export function StoreCarousel({ slides }: { slides: StoreSlide[] }) {
  const [i, setI] = useState(0)
  const count = slides.length
  useEffect(() => {
    if (count < 2) return
    const t = setInterval(() => setI((n) => (n + 1) % count), 5000)
    return () => clearInterval(t)
  }, [count])
  if (!count) return null
  const go = (n: number) => setI((n + count) % count)

  return (
    <section className="relative overflow-hidden rounded-3xl bg-[#1d1d1f] text-white h-[320px] sm:h-[400px]" aria-roledescription="carousel">
      {slides.map((s, n) => (
        <Link key={s.id} href={s.href} aria-hidden={n !== i} tabIndex={n === i ? 0 : -1}
          className={`absolute inset-0 flex items-end transition-opacity duration-700 ${n === i ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
          {s.imageUrl /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={s.imageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <div className="absolute inset-0 bg-gradient-to-br from-[#2b2b30] to-[#0d0d10]" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
          <div className="relative p-8 sm:p-12 max-w-2xl">
            <p className="text-xs uppercase tracking-[0.2em] text-white/70">{s.subtitle}</p>
            <h2 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tight">{s.title}</h2>
          </div>
        </Link>
      ))}
      {count > 1 && (
        <>
          <button onClick={() => go(i - 1)} aria-label="Previous" className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-black grid place-items-center"><ChevronLeft className="w-5 h-5" /></button>
          <button onClick={() => go(i + 1)} aria-label="Next" className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-black grid place-items-center"><ChevronRight className="w-5 h-5" /></button>
          <div className="absolute bottom-4 right-6 flex gap-2">
            {slides.map((s, n) => <button key={s.id} onClick={() => setI(n)} aria-label={`Slide ${n + 1}`} className={`h-2 rounded-full transition-all ${n === i ? "w-6 bg-white" : "w-2 bg-white/50"}`} />)}
          </div>
        </>
      )}
    </section>
  )
}
