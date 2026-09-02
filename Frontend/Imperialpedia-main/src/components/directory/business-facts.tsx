import { Check, X } from 'lucide-react';
import type { BusinessAttributeGroup, BusinessService } from '@/lib/directory/types';

/**
 * Services and attributes.
 *
 * Both sections vanish entirely when empty. Neither renders a "no services listed" placeholder:
 * an absent section reads as a sparse listing, while a placeholder reads as a broken page.
 */

export function BusinessServices({ services }: { services: BusinessService[] }) {
  if (!services || services.length === 0) return null;

  return (
    <section className="mb-8" aria-labelledby="services-heading">
      <h2 id="services-heading" className="mb-4 border-t-2 border-foreground pt-3 font-ui text-xs font-bold uppercase tracking-[0.14em]">
        Services
      </h2>
      <ul className="flex flex-wrap gap-2">
        {services.map((service) => (
          <li
            key={service.id}
            className="border border-border bg-secondary/60 px-3 py-1.5 text-sm"
            // The description is supplementary, not a second visible line — it would turn a
            // compact chip list into a wall of text.
            title={service.description || undefined}
          >
            {service.name}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Attributes, grouped.
 *
 * A boolean `false` is rendered as an explicit "no", not hidden. "No wheelchair access" is
 * information a visitor needs, and omitting it would be indistinguishable from "unknown" —
 * which is the one thing a listing must never blur.
 */
export function BusinessAttributes({ groups }: { groups: BusinessAttributeGroup[] }) {
  if (!groups || groups.length === 0) return null;

  return (
    <section className="mb-8" aria-labelledby="attributes-heading">
      <h2 id="attributes-heading" className="mb-4 border-t-2 border-foreground pt-3 font-ui text-xs font-bold uppercase tracking-[0.14em]">
        Good to know
      </h2>
      <div className="space-y-4">
        {groups.map((group) => (
          <div key={group.name}>
            <h3 className="mb-2 font-ui text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{group.name}</h3>
            <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {group.items.map((attribute) => (
                <li key={attribute.key} className="flex items-center gap-2 text-sm">
                  {typeof attribute.value === 'boolean' ? (
                    <>
                      {attribute.value ? (
                        <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                      ) : (
                        <X className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                      <span className={attribute.value ? '' : 'text-muted-foreground'}>
                        {attribute.label}
                      </span>
                      {/* The icon carries the meaning visually; this carries it to a screen
                          reader, which would otherwise hear only the label. */}
                      <span className="sr-only">: {attribute.value ? 'yes' : 'no'}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-muted-foreground">{attribute.label}:</span>
                      <span>{String(attribute.value)}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
