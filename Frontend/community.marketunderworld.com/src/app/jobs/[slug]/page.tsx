import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Breadcrumbs } from "@/components/ui/breadcrumb";
import { ApplyCta, BulletList, JsonLdScript, RoleLinkList } from "@/components/jobs/jobs-ui";
import { TALENT_ROLES } from "@/data/talent-roles";
import { SITE } from "@/lib/clubs-seo";
import { HOW_TO_APPLY, SAFETY_RULES, breadcrumbLd, categoryBySlug, categoryUrl, faqLd, relatedRoles, roleBySlug, roleFaqs, roleUrl, webPageLd } from "@/lib/talent-guides";

// Only the roles in the data file exist. Anything else is a real 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return TALENT_ROLES.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const role = roleBySlug(slug);
  if (!role) notFound();
  return {
    // absolute: the workbook titles are already written to the right length, so the site suffix is not added.
    title: { absolute: role.metaTitle },
    description: role.metaDescription,
    keywords: role.keywords,
    alternates: { canonical: roleUrl(role) },
    openGraph: { images: ["/og-image.png"], title: role.metaTitle, description: role.metaDescription, type: "website", url: `${SITE}${roleUrl(role)}` },
    twitter: { card: "summary_large_image", title: role.metaTitle, description: role.metaDescription },
  };
}

export default async function RolePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const role = roleBySlug(slug);
  if (!role) notFound();
  const category = categoryBySlug(role.category)!;
  const faqs = roleFaqs(role, category);
  const related = relatedRoles(role);
  const jsonLd = [
    webPageLd(role.metaTitle, role.metaDescription, roleUrl(role)),
    breadcrumbLd([{ name: "Jobs", path: "/jobs" }, { name: category.name, path: categoryUrl(category) }, { name: role.title, path: roleUrl(role) }]),
    faqLd(faqs),
  ];

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-[#1a1a1a]">
      <Navbar />
      <main className="max-w-[1000px] mx-auto px-5 sm:px-8 pt-28 pb-20">
        <JsonLdScript data={jsonLd} />
        <Breadcrumbs items={[{ label: "Jobs", href: "/jobs" }, { label: category.name, href: categoryUrl(category) }, { label: role.title }]} />

        <header className="mt-8 max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-widest text-red-700">{category.name}</p>
          <h1 className="mt-2 text-3xl md:text-5xl font-bold tracking-tight leading-tight">{role.title} in Mumbai</h1>
          <p className="mt-4 text-lg text-gray-600 leading-relaxed">{role.summary}</p>
          <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3 text-sm">
            <div><dt className="text-gray-500">Where</dt><dd className="font-semibold">Mumbai, Maharashtra</dd></div>
            <div><dt className="text-gray-500">Booked</dt><dd className="font-semibold">{role.engagement}</dd></div>
            <div><dt className="text-gray-500">Age</dt><dd className="font-semibold">{role.adultOnly ? "18+ only" : "Set in each brief"}</dd></div>
          </dl>
        </header>

        <section className="mt-10 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-[15px] leading-relaxed text-amber-950">
          <h2 className="font-bold">About this page</h2>
          <p className="mt-1">This is a guide to the kind of work, not a job offer. Openings come from clients and change often, so the live list on the <Link href="/locals" className="underline underline-offset-2 font-semibold">Locals page</Link> is the place to see what is open today.</p>
        </section>

        <div className="mt-12 grid gap-12">
          <section>
            <h2 className="text-2xl font-bold">What clients look for in a {role.title.replace(/ \(18\+\)$/, "")}</h2>
            <p className="mt-3 text-gray-700 leading-relaxed max-w-3xl">{role.lookFor}</p>
          </section>

          <section>
            <h2 className="text-2xl font-bold">About {category.name} work in Mumbai</h2>
            <p className="mt-3 text-gray-700 leading-relaxed max-w-3xl">{category.intro}</p>
            <div className="mt-6 grid md:grid-cols-2 gap-8">
              <div>
                <h3 className="font-bold mb-3">What the work involves</h3>
                <BulletList items={category.involves} />
              </div>
              <div>
                <h3 className="font-bold mb-3">Who can apply</h3>
                <BulletList items={category.whoCanApply} />
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-bold">Eligibility and safety</h2>
            <p className="mt-3 text-gray-700 leading-relaxed max-w-3xl">{role.safetyNote}</p>
            <div className="mt-5"><BulletList items={SAFETY_RULES} /></div>
          </section>

          <section>
            <h2 className="text-2xl font-bold">What to prepare</h2>
            <div className="mt-4"><BulletList items={category.prepare} /></div>
          </section>

          <section>
            <h2 className="text-2xl font-bold">How to apply</h2>
            <ol className="mt-5 grid md:grid-cols-3 gap-4">
              {HOW_TO_APPLY.map((s, i) => (
                <li key={s.title} className="rounded-xl border border-gray-200 bg-white p-5">
                  <span className="text-xs font-bold text-red-700">Step {i + 1}</span>
                  <h3 className="mt-1 font-bold">{s.title}</h3>
                  <p className="mt-2 text-sm text-gray-600 leading-relaxed">{s.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <ApplyCta />

          <section>
            <h2 className="text-2xl font-bold">Frequently asked questions</h2>
            <div className="mt-4 divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
              {faqs.map((f) => (
                <details key={f.q} className="group p-5">
                  <summary className="cursor-pointer min-h-11 flex items-center font-semibold list-none">{f.q}</summary>
                  <p className="mt-2 text-gray-700 leading-relaxed">{f.a}</p>
                </details>
              ))}
            </div>
          </section>

          {related.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold">More {category.name} roles in Mumbai</h2>
              <div className="mt-3"><RoleLinkList roles={related} /></div>
              <p className="mt-4 text-sm"><Link href={categoryUrl(category)} className="font-semibold text-red-700 hover:underline underline-offset-2">All {category.name} roles</Link> · <Link href="/jobs" className="font-semibold text-red-700 hover:underline underline-offset-2">All Mumbai casting and talent roles</Link></p>
            </section>
          )}

          <p className="text-sm text-gray-500">Questions or a concern about a casting call? <Link href="/contact" className="underline underline-offset-2">Contact the team</Link> or use the <Link href="/grievance" className="underline underline-offset-2">grievance page</Link>.</p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
