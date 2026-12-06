import { Helmet } from "react-helmet-async";
import { Link, useLocation } from "react-router";
import { pageFor, SITE_URL } from "@/data/publicPages";

/** Per-page address, breadcrumb and (for pages without their own SEOHead) title and description. */
export function RouteMeta() {
  const { pathname } = useLocation();
  const page = pageFor(pathname);
  if (!page) return null;

  const url = `${SITE_URL}${page.path === "/" ? "/" : page.path}`;
  const isHome = page.path === "/";
  const jsonLd = isHome
    ? {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "Baalvion NetStack",
        legalName: "Baalvion Industries Private Limited",
        url: SITE_URL,
      }
    : {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: page.label, item: url },
        ],
      };

  return (
    <>
      <Helmet>
        <link rel="canonical" href={url} />
        <meta property="og:url" content={url} />
        {page.title && <title>{`${page.title} | Baalvion NetStack`}</title>}
        {page.description && <meta name="description" content={page.description} />}
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      </Helmet>
      {!isHome && (
        <nav aria-label="Breadcrumb" className="container mx-auto px-4 pt-4 text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">Home</Link>
          <span aria-hidden className="px-2">/</span>
          <span aria-current="page">{page.label}</span>
        </nav>
      )}
    </>
  );
}
