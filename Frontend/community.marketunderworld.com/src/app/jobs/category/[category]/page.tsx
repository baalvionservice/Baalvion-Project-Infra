import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Breadcrumbs } from "@/components/ui/breadcrumb";
import { ApplyCta, BulletList, JsonLdScript } from "@/components/jobs/jobs-ui";
import { SITE } from "@/lib/clubs-seo";
import { TALENT_CATEGORIES, breadcrumbLd, categoryBySlug, categoryUrl, faqLd, itemListLd, rolesInCategory, roleUrl, webPageLd } from "@/lib/talent-guides";

export const dynamicParams = false;

export function generateStaticParams() {
  return TALENT_CATEGORIES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category } = await params;
  const c = categoryBySlug(category);
  if (!c) notFound();
  return {
    title: c.metaTitle,
    description: c.metaDescription,
    alternates: { canonical: categoryUrl(c) },
    openGraph: { images: ["/og-image.png"], title: c.metaTitle, description: c.metaDescription, type: "website", url: `${SITE}${categoryUrl(c)}` },
    twitter: { card: "summary_large_image", title: c.metaTitle, description: c.metaDescription },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const c = categoryBySlug(category);
  if (!c) notFound();
  const roles = rolesInCategory(c.slug);
  const jsonLd = [
    webPageLd(c.metaTitle, c.metaDescription, categoryUrl(c)),
    breadcrumbLd([{ name: "Jobs", path: "/jobs" }, { name: c.name, path: categoryUrl(c) }]),
    itemListLd(`${c.name} roles in Mumbai`, roles.map((r) => ({ name: r.title, path: roleUrl(r) }))),
    faqLd(c.faqs),
  ];
  return (
    <div className="min-h-screen bg-[#f6f7f9] text-[#1a1a1a]">
      <Navbar />
      <main className="max-w-[1100px] mx-auto px-5 sm:px-8 pt-28 pb-20">
        <JsonLdScript data={jsonLd} />
        <Breadcrumbs className="[&_[aria-current=page]]:text-gray-700" items={[{ label: "Jobs", href: "/jobs" }, { label: c.name }]} />
        <header className="mt-8 max-w-3xl">
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight leading-tight">{c.name} roles in Mumbai</h1>
          <p className="mt-4 text-lg text-gray-600 leading-relaxed">{c.intro}</p>
        </header>

        <section className="mt-10">
          <h2 className="text-2xl font-bold">All {roles.length} roles</h2>
          <ul className="mt-5 grid sm:grid-cols-2 gap-4">
            {roles.map((r) => (
              <li key={r.id}>
                <Link href={roleUrl(r)} className="block h-full rounded-xl border border-gray-200 bg-white p-5 hover:border-black transition-colors">
                  <h3 className="font-bold">{r.title}</h3>
                  <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">{r.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-12 grid md:grid-cols-2 gap-8">
          <section><h2 className="text-xl font-bold mb-3">What the work involves</h2><BulletList items={c.involves} /></section>
          <section><h2 className="text-xl font-bold mb-3">Who can apply</h2><BulletList items={c.whoCanApply} /></section>
        </div>

        <div className="mt-12"><ApplyCta /></div>

        <section className="mt-12">
          <h2 className="text-2xl font-bold">Frequently asked questions</h2>
          <div className="mt-4 divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
            {c.faqs.map((f) => (
              <details key={f.q} className="p-5"><summary className="cursor-pointer min-h-11 flex items-center font-semibold list-none">{f.q}</summary><p className="mt-2 text-gray-700 leading-relaxed">{f.a}</p></details>
            ))}
          </div>
        </section>
        <p className="mt-10 text-sm"><Link href="/jobs" className="font-semibold text-red-700 hover:underline underline-offset-2">All Mumbai casting and talent roles</Link></p>
      </main>
      <Footer />
    </div>
  );
}
