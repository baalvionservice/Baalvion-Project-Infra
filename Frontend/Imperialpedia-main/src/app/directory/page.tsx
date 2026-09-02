import Link from 'next/link';
import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo/metadata-builder';
import { getDirectoryLanding } from '@/lib/directory/api';
import { directoryConfig, directoryHref, directoryUrl } from '@/config/directory';

export const revalidate = 3600;

export const metadata: Metadata = buildMetadata({
  title: 'Global Business Directory',
  description:
    'Find businesses worldwide by country, city and category. Browse verified contact details, addresses and websites in the Imperialpedia business directory.',
  canonical: directoryUrl(),
});

/**
 * Directory landing page — the hub that explains what the directory is and links into the
 * country and category trees. Always indexable: it is the one page whose value does not
 * depend on how many listings sit beneath it.
 */
export default async function DirectoryLandingPage() {
  const data = await getDirectoryLanding();

  const countries = data?.countries ?? [];
  const categories = data?.categories ?? [];
  // Only surface countries that actually have listings — linking to empty shells is exactly
  // the thin-page pattern the indexability rules exist to prevent.
  const populatedCountries = countries.filter((c) => c.business_count > 0);

  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <header className="mb-10">
        <h1 className="text-4xl font-bold tracking-tight">{directoryConfig.brandName}</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          A worldwide directory of businesses, organised by country, region, city and category.
          Each listing carries the contact details, address and website we hold for that
          business — and nothing we do not.
        </p>
      </header>

      <section className="mb-12">
        <h2 className="mb-4 text-xl font-semibold">Browse by country</h2>
        {populatedCountries.length > 0 ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {populatedCountries.map((country) => (
              <li key={country.id}>
                <Link
                  href={directoryHref(country.slug)}
                  className="flex items-baseline justify-between rounded-md border px-3 py-2 text-sm hover:bg-muted"
                >
                  <span>{country.name}</span>
                  <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                    {country.business_count.toLocaleString()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Country listings are being prepared and will appear here as businesses are added.
          </p>
        )}
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Browse by category</h2>
        {categories.length > 0 ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {categories.map((category) => (
              <li key={category.id}>
                <span className="flex items-baseline justify-between rounded-md border px-3 py-2 text-sm">
                  <span>{category.name}</span>
                  {typeof category.business_count === 'number' && category.business_count > 0 && (
                    <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                      {category.business_count.toLocaleString()}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Categories are being prepared and will appear here shortly.
          </p>
        )}
        {/* Categories are intentionally not linked at global scope: a bare /directory/{category}
            page spanning every country is the definition of a thin aggregate. Category pages
            are reachable from within a location, where they describe something real. */}
      </section>
    </main>
  );
}
