import Link from "next/link";
import { SITE_URL } from "@/lib/site";
export default function LegalPage({ title, path, children }: { title: string; path: string; children: React.ReactNode }) {
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
    { "@type": "ListItem", position: 2, name: title, item: SITE_URL + path }] };
  return (<main className="sec">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
    <nav aria-label="Breadcrumb" className="muted"><Link href="/" className="link">Home</Link> / <span>{title}</span></nav>
    <h1 style={{ fontSize: 40 }}>{title}</h1>{children}
    <p><Link href="/privacy" className="link">Privacy</Link> · <Link href="/terms" className="link">Terms</Link> · <Link href="/refunds" className="link">Refunds and cancellations</Link> · <Link href="/contact" className="link">Contact</Link></p>
  </main>);
}
