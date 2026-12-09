import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { commitments, milestones, products, quarry, services } from "@/lib/corporate";
import { photoCredits } from "@/lib/photo-credits";

const WRAP = "mx-auto w-full max-w-7xl px-5 md:px-8";

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="flex-1">
        {children}
        <CallToAction />
        <Credits />
      </main>
      <Footer />
    </div>
  );
}

// Lazy unless `priority`: only the picture at the top of a page is needed straight away.
export function Photo({ name, alt, className = "", priority = false }: { name: string; alt: string; className?: string; priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/images/photos/${name}.webp`} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" alt={`${alt} (representative image)`} className={`object-cover ${className}`} />
  );
}

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return (
    <p className={`mb-4 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.25em] ${light ? "text-amber-400" : "text-amber-700"}`}>
      <span className="h-px w-10 bg-current" />
      {children}
    </p>
  );
}

function EnquiryButton({ label = "Request a quotation" }: { label?: string }) {
  return (
    <Link href="/contact" className="inline-flex items-center gap-3 bg-amber-500 px-8 py-4 text-sm font-bold uppercase tracking-wider text-slate-950 transition hover:bg-amber-400">
      {label} <ArrowRight className="h-4 w-4" />
    </Link>
  );
}

export function Hero({ title, subtitle, image, tall = false }: { title: string; subtitle: string; image: string; tall?: boolean }) {
  return (
    <section className={`relative isolate flex items-end overflow-hidden bg-slate-950 ${tall ? "min-h-[82vh]" : "min-h-[52vh]"}`}>
      <Photo name={image} alt={title} className="absolute inset-0 -z-20 h-full w-full" priority />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/95 via-slate-950/70 to-slate-950/20" />
      <div className={`${WRAP} pb-16 pt-28`}>
        <Eyebrow light>Baalvion Mining · Odisha, India</Eyebrow>
        <h1 className={`max-w-4xl font-headline font-bold leading-[1.05] tracking-tight text-white ${tall ? "text-5xl md:text-7xl" : "text-4xl md:text-6xl"}`}>{title}</h1>
        <p className="mt-6 max-w-2xl text-lg text-slate-200 md:text-xl">{subtitle}</p>
        <div className="mt-10 flex flex-wrap gap-4">
          <EnquiryButton />
          <Link href="/products" className="inline-flex items-center border border-white/40 px-8 py-4 text-sm font-bold uppercase tracking-wider text-white hover:bg-white/10">
            View products
          </Link>
        </div>
        <p className="mt-10 text-[11px] text-slate-400">Representative image</p>
      </div>
    </section>
  );
}

export function FactStrip() {
  const facts = [
    ["Odisha", "Quarry in Koraput district"],
    [String(products.length), "Stone and aggregate grades"],
    [String(services.length), "Services from quarry to site"],
    ["2024", "Quarry lease executed"],
  ];
  return (
    <section className="bg-amber-500 text-slate-950">
      <div className={`${WRAP} grid grid-cols-2 divide-slate-950/15 md:grid-cols-4 md:divide-x`}>
        {facts.map(([big, small]) => (
          <div key={small} className="py-8 md:px-8">
            <p className="font-headline text-4xl font-bold md:text-5xl">{big}</p>
            <p className="mt-1 text-sm font-medium">{small}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Section({ title, lead, eyebrow, dark = false, tint = false, children }: { title: string; lead: string; eyebrow?: string; dark?: boolean; tint?: boolean; children: React.ReactNode }) {
  return (
    <section className={dark ? "bg-slate-950 text-white" : tint ? "bg-stone-100" : "bg-white"}>
      <div className={`${WRAP} py-20 md:py-28`}>
        <div className="mb-12 max-w-3xl">
          {eyebrow && <Eyebrow light={dark}>{eyebrow}</Eyebrow>}
          <h2 className="font-headline text-3xl font-bold tracking-tight md:text-5xl">{title}</h2>
          <p className={`mt-5 text-lg ${dark ? "text-slate-300" : "text-slate-600"}`}>{lead}</p>
        </div>
        {children}
      </div>
    </section>
  );
}

export function About() {
  return (
    <section className="grid lg:grid-cols-2">
      <Photo name="quarry" alt="Excavator working in a stone quarry" className="h-full min-h-[420px] w-full" />
      <div className="flex flex-col justify-center bg-stone-100 px-6 py-20 md:px-16">
        <Eyebrow>Who we are</Eyebrow>
        <h2 className="font-headline text-3xl font-bold tracking-tight text-slate-950 md:text-5xl">From the quarry face to your project</h2>
        <p className="mt-6 text-lg text-slate-600">
          Baalvion Mining is the quarry and stone supply business of Baalvion Industries Private Limited, based in Odisha, India. We quarry, crush and supply stone for construction and infrastructure.
        </p>
        <p className="mt-4 text-lg text-slate-600">
          Contractors, public works bidders, manufacturers and overseas buyers can tell us the size, quantity, specification and destination, and we reply with what we can supply.
        </p>
        <div className="mt-10">
          <EnquiryButton label="Talk to our team" />
        </div>
      </div>
    </section>
  );
}

export function Sectors() {
  const sectors = [
    { image: "road", title: "Roads and highways", text: "Sub-base, base course and surfacing aggregates." },
    { image: "bridge", title: "Bridges and buildings", text: "Graded aggregate for structural concrete." },
    { image: "port", title: "Ports and coastal works", text: "Armour and protection stone graded to order." },
    { image: "hero", title: "Airports and industry", text: "Bulk supply for pavements, yards and plants." },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {sectors.map((s) => (
        <div key={s.title} className="group relative h-96 overflow-hidden">
          <Photo name={s.image} alt={s.title} className="absolute inset-0 h-full w-full transition duration-700 group-hover:scale-105" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
          <div className="absolute bottom-0 p-6 text-white">
            <h3 className="font-headline text-2xl font-bold">{s.title}</h3>
            <p className="mt-2 text-sm text-slate-300">{s.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function QuarryCard() {
  return (
    <div className="border-t-4 border-amber-500 bg-white p-8 text-slate-950 shadow-2xl md:p-12">
      <h3 className="mb-8 font-headline text-3xl font-bold">{quarry.name}</h3>
      <dl className="grid gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
        {quarry.facts.map(([label, value]) => (
          <div key={label} className="border-t border-slate-200 py-5">
            <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">{label}</dt>
            <dd className="mt-2 text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ProductGrid() {
  return (
    <>
      <div className="grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => (
          <div key={p.name} className="group bg-white p-8 transition hover:bg-slate-950">
            <p className="font-headline text-3xl font-bold text-amber-600 group-hover:text-amber-400">{p.size}</p>
            <h3 className="mt-4 text-lg font-bold text-slate-950 group-hover:text-white">{p.name}</h3>
            <p className="mt-3 text-slate-600 group-hover:text-slate-300">{p.use}</p>
          </div>
        ))}
      </div>
      <p className="mt-6 text-sm text-slate-500">
        Availability, grading and test results are confirmed with each quotation. Check that the material meets your project specification before ordering.
      </p>
    </>
  );
}

export function ServiceGrid() {
  return (
    <div className="grid gap-x-12 md:grid-cols-2 lg:grid-cols-3">
      {services.map((s, i) => (
        <div key={s.title} className="border-t border-current/20 py-8">
          <p className="font-headline text-sm font-bold text-amber-500">{String(i + 1).padStart(2, "0")}</p>
          <h3 className="mt-3 font-headline text-2xl font-bold">{s.title}</h3>
          <p className="mt-3 opacity-75">{s.text}</p>
        </div>
      ))}
    </div>
  );
}

export function CommitmentGrid() {
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {commitments.map((c) => (
        <div key={c.title} className="border-t-4 border-amber-500 bg-white p-8 text-slate-950 shadow-sm">
          <h3 className="font-headline text-2xl font-bold">{c.title}</h3>
          <p className="mt-4 text-slate-600">{c.text}</p>
        </div>
      ))}
    </div>
  );
}

export function Milestones() {
  return (
    <ol className="grid gap-8 md:grid-cols-2">
      {milestones.map((m) => (
        <li key={m.when} className="border-l-4 border-amber-500 pl-6">
          <p className="font-headline text-3xl font-bold">{m.when}</p>
          <p className="mt-2 text-slate-600">{m.what}</p>
        </li>
      ))}
    </ol>
  );
}

function CallToAction() {
  return (
    <section className="relative isolate overflow-hidden bg-slate-950">
      <Photo name="port" alt="Rock armour along a shoreline" className="absolute inset-0 -z-20 h-full w-full opacity-40" />
      <div className={`${WRAP} flex flex-col items-start justify-between gap-8 py-20 md:flex-row md:items-center`}>
        <div>
          <h2 className="font-headline text-3xl font-bold text-white md:text-4xl">Planning a project?</h2>
          <p className="mt-3 text-lg text-slate-300">Send us your sizes, quantity and destination.</p>
        </div>
        <EnquiryButton />
      </div>
    </section>
  );
}

function Credits() {
  return (
    <details className="bg-slate-950 px-5 py-4 text-xs text-slate-500">
      <summary className="mx-auto max-w-7xl cursor-pointer">Photographs are representative and do not show our sites. Photo credits</summary>
      <ul className="mx-auto mt-3 max-w-7xl space-y-1">
        {photoCredits.map((c) => (
          <li key={c.file}>
            <a href={c.source} target="_blank" rel="noopener noreferrer" className="underline">{c.title}</a> by {c.artist}, {c.licence}, resized
          </li>
        ))}
      </ul>
    </details>
  );
}
