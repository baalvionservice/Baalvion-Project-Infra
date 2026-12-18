import Link from "next/link";
import { brand } from "@/content";
import { SITE_URL } from "@/lib/site";
const links: [string, string][] = [["Why Baalvion Jets", "/why-baalvion-jets"], ["Empty legs", "/empty-legs"], ["Payments", "/payments"], ["Pricing", "/pricing"], ["For operators", "/for-operators"], ["Join", "/join"], ["Member area", "/dashboard"]];
// Frame for every page except the home page: simple header, breadcrumb, footer.
export default function Shell({ title, path, children, wide }: { title: string; path: string; children: React.ReactNode; wide?: boolean }) {
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" }, { "@type": "ListItem", position: 2, name: title, item: SITE_URL + path }] };
  return (<>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
    <header className="snav"><Link href="/" className="logo">{brand.name}</Link>
      <nav aria-label="Main">{links.map(([t, h]) => <Link key={h} href={h}>{t}</Link>)}</nav>
      <Link href="/#book" className="btn sm">Request a flight</Link></header>
    <main className={"page" + (wide ? " wide" : "")}>
      <nav aria-label="Breadcrumb" className="muted crumbs"><Link href="/" className="link">Home</Link> / <span>{title}</span></nav>
      {children}
    </main>
    <footer className="foot"><nav>{links.map(([t, h]) => <Link key={h} href={h}>{t}</Link>)}<Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/refunds">Refunds</Link><Link href="/contact">Contact</Link></nav>
      <strong>{brand.full}</strong> <span className="muted">· a brand of {brand.legal}</span>
      <p>Call or WhatsApp: <a href={"tel:+" + brand.phoneRaw}>{brand.phone}</a> · <a href={"mailto:" + brand.email}>{brand.email}</a></p>
      <p className="muted">{brand.full} is a charter broker and does not own or operate aircraft. Flights are operated by licensed operators.</p></footer>
  </>);
}
