import type { BusinessImage } from '@/lib/directory/types';

/**
 * Business photo gallery.
 *
 * Deliberately plain <img>, not next/image: this deployment runs with
 * `images.unoptimized: true` (see next.config.ts — Vercel's Image Optimization API returns 402
 * sitewide once its quota is hit, which took every image on the site dark). next/image in that
 * mode adds a wrapper and a client component while emitting the same raw src, so it buys
 * nothing here and costs a hydration boundary.
 *
 * Core Web Vitals are handled explicitly instead:
 *   - the primary image loads EAGERLY with fetchPriority="high" — it is the LCP element
 *   - every other image is lazy and decodes async, so a 12-photo gallery costs one request
 *   - width/height (or an aspect-ratio box) reserve space, so the gallery cannot shift layout
 *   - `sizes` lets the browser pick sensibly once responsive sources exist
 */

// Matches the grid below, so the browser can choose before layout completes.
const GALLERY_SIZES = '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw';

export function BusinessGallery({
  images,
  businessName,
}: {
  images: BusinessImage[];
  businessName: string;
}) {
  if (!images || images.length === 0) return null;

  const [primary, ...rest] = images;

  return (
    <section className="mb-8" aria-labelledby="photos-heading">
      <h2 id="photos-heading" className="mb-4 border-t-2 border-foreground pt-3 font-ui text-xs font-bold uppercase tracking-[0.14em]">
        Photos
      </h2>

      <figure className="mb-3">
        <img
          src={primary.url}
          // Falls back to a factual description rather than an empty alt: a photo of the
          // business is content, and an unnamed image is unusable to a screen reader.
          alt={primary.alt || `Photograph of ${businessName}`}
          width={primary.width ?? undefined}
          height={primary.height ?? undefined}
          sizes="(min-width: 1024px) 66vw, 100vw"
          // The LCP element: never lazy, and hinted as high priority.
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="w-full border border-border bg-muted object-cover"
          // Reserves space when the source did not state intrinsic dimensions, so the page
          // does not jump when the image arrives.
          style={primary.width && primary.height ? undefined : { aspectRatio: '3 / 2' }}
        />
        {primary.caption && (
          <figcaption className="mt-1.5 text-xs text-muted-foreground">{primary.caption}</figcaption>
        )}
      </figure>

      {rest.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {rest.map((image) => (
            <li key={image.id}>
              <figure>
                <img
                  src={image.url}
                  alt={image.alt || `Photograph of ${businessName}`}
                  width={image.width ?? undefined}
                  height={image.height ?? undefined}
                  sizes={GALLERY_SIZES}
                  // Below the fold: fetched only if the visitor scrolls to it.
                  loading="lazy"
                  decoding="async"
                  className="w-full border border-border bg-muted object-cover"
                  style={image.width && image.height ? undefined : { aspectRatio: '3 / 2' }}
                />
                {image.caption && (
                  <figcaption className="mt-1 text-xs text-muted-foreground">{image.caption}</figcaption>
                )}
              </figure>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
