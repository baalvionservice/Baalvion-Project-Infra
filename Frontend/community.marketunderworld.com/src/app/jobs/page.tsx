import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Breadcrumbs } from "@/components/ui/breadcrumb";
import { ApplyCta, JsonLdScript, RoleLinkList } from "@/components/jobs/jobs-ui";
import { TALENT_ROLES } from "@/data/talent-roles";
import { SITE } from "@/lib/clubs-seo";
import { SAFETY_RULES, TALENT_CATEGORIES, breadcrumbLd, categoryUrl, faqLd, itemListLd, rolesInCategory, roleUrl, webPageLd } from "@/lib/talent-guides";
import { BulletList } from "@/components/jobs/jobs-ui";

const title = "Casting, Modelling & Talent Jobs in Mumbai";
const description = `${TALENT_ROLES.length} kinds of casting, modelling, hosting and creator work in Mumbai. See what each role asks for, who can apply and how to apply for free.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/jobs" },
  openGraph: { images: ["/og-image.png"], title, description, type: "website", url: `${SITE}/jobs` },
  twitter: { card: "summary_large_image", title, description },
};

const FAQS = [
  { q: "Is applying free?", a: "Yes. Applying to a casting post on Hell Road is free with a free account. Never pay anyone for a guaranteed role." },
  { q: "Are these pages job offers?", a: "No. They are guides to the kinds of work available in Mumbai. The live casting calls, which are the actual openings, are on the Locals page." },
  { q: "How does Hell Road handle applications?", a: "The Hell Road team reviews each application and contacts you using the details you gave. The contact details of people who post casting calls are not shown publicly." },
];

export default function JobsHubPage() {
  const jsonLd = [
    webPageLd(title, description, "/jobs"),
    breadcrumbLd([{ name: "Jobs", path: "/jobs" }]),
    itemListLd("Casting, modelling and talent roles in Mumbai", [...TALENT_ROLES].sort((a, b) => a.rank - b.rank).map((r) => ({ name: r.title, path: roleUrl(r) }))),
    faqLd(FAQS),
  ];
  return (
    <div className="min-h-screen bg-[#f6f7f9] text-[#1a1a1a]">
      <Navbar />
      <main className="max-w-[1100px] mx-auto px-5 sm:px-8 pt-28 pb-20">
        <JsonLdScript data={jsonLd} />
        <Breadcrumbs className="[&_[aria-current=page]]:text-gray-700" items={[{ label: "Jobs" }]} />
        <header className="mt-8 max-w-3xl">
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight leading-tight">Casting, modelling and talent jobs in Mumbai</h1>
          <p className="mt-4 text-lg text-gray-600 leading-relaxed">
            A guide to {TALENT_ROLES.length} kinds of work across television, film, YouTube, modelling, advertising, events and creator content in Mumbai. Each guide explains what the role involves, who can apply and how to apply through Hell Road.
          </p>
          <p className="mt-3 text-gray-600 leading-relaxed">These are guides to the kind of work, not job offers. The casting calls that are open today are on the <Link href="/locals" className="underline underline-offset-2 font-semibold">Locals page</Link>.</p>
        </header>

        <nav aria-label="Categories" className="mt-10">
          <h2 className="text-2xl font-bold">Browse by category</h2>
          <ul className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {TALENT_CATEGORIES.map((c) => (
              <li key={c.slug}>
                <Link href={categoryUrl(c)} className="block h-full rounded-xl border border-gray-200 bg-white p-5 hover:border-black transition-colors">
                  <h3 className="font-bold">{c.name}</h3>
                  <p className="mt-1 text-sm text-gray-500">{rolesInCategory(c.slug).length} roles</p>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-14 grid gap-12">
          {TALENT_CATEGORIES.map((c) => (
            <section key={c.slug} aria-labelledby={`cat-${c.slug}`}>
              <h2 id={`cat-${c.slug}`} className="text-xl font-bold"><Link href={categoryUrl(c)} className="hover:underline underline-offset-2">{c.name}</Link></h2>
              <div className="mt-2"><RoleLinkList roles={rolesInCategory(c.slug)} /></div>
            </section>
          ))}
        </div>

        <section className="mt-14">
          <h2 className="text-2xl font-bold">Stay safe when you apply</h2>
          <div className="mt-4"><BulletList items={SAFETY_RULES} /></div>
          <p className="mt-4 text-sm text-gray-600">Read the full <Link href="/casting-terms" className="underline underline-offset-2 font-semibold">Casting and Talent Terms</Link>.</p>
        </section>

        <div className="mt-12"><ApplyCta heading="Start with a free account" /></div>

        <section className="mt-12">
          <h2 className="text-2xl font-bold">Frequently asked questions</h2>
          <div className="mt-4 divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
            {FAQS.map((f) => (
              <details key={f.q} className="p-5"><summary className="cursor-pointer min-h-11 flex items-center font-semibold list-none">{f.q}</summary><p className="mt-2 text-gray-700 leading-relaxed">{f.a}</p></details>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
