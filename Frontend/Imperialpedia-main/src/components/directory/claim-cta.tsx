import Link from 'next/link';
import { BadgeCheck, ShieldQuestion, Settings2 } from 'lucide-react';
import type { BusinessOwnership } from '@/lib/directory/types';

/**
 * Ownership panel: claim, manage, or "already claimed".
 *
 * The wording is doing real work here. "Claimed" and "Verified" are different facts and are
 * never merged into one badge:
 *
 *   - a provider supplying rich data means only that a vendor described this business;
 *   - "Claimed" means someone asserted ownership AND a reviewer approved it;
 *   - "Owner-verified" is set by that review and by nothing else.
 *
 * So this panel never claims the platform checked something it did not, and never describes
 * the BUSINESS as verified — only the owner's relationship to the listing.
 *
 * Visually it is the one place the gold accent appears on the page, which is what makes the
 * claim prompt read as an invitation rather than another grey box.
 */
export function ClaimPanel({
  ownership,
  businessId,
  businessName,
}: {
  ownership: BusinessOwnership;
  businessId: string;
  businessName: string;
}) {
  if (ownership.viewerIsOwner) {
    return (
      <div className="mt-4 border border-border">
        <h2 className="flex items-center gap-2 border-b border-border bg-secondary px-4 py-2.5 font-ui text-[11px] font-bold uppercase tracking-[0.12em] text-secondary-foreground">
          <Settings2 className="h-3.5 w-3.5" aria-hidden />
          Your listing
        </h2>
        <div className="p-4">
          <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
            You have an approved claim on {businessName}.
          </p>
          <Link
            href={`/directory/manage/${businessId}`}
            className="inline-flex w-full items-center justify-center bg-primary px-4 py-2.5 font-ui text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
          >
            Manage this listing
          </Link>
        </div>
      </div>
    );
  }

  if (ownership.isClaimed) {
    return (
      <div className="mt-4 border border-border">
        <h2 className="flex items-center gap-2 border-b border-border bg-secondary px-4 py-2.5 font-ui text-[11px] font-bold uppercase tracking-[0.12em] text-secondary-foreground">
          <BadgeCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden />
          Claimed listing
        </h2>
        <p className="p-4 text-sm leading-relaxed text-muted-foreground">
          {/* Precise: the owner verified their relationship to the business. It says nothing
              about the quality, legitimacy or safety of the business itself. */}
          The owner of this business has verified their listing with us.
        </p>
      </div>
    );
  }

  // Not claimable (inactive, or flagged as a duplicate): show nothing rather than offer a
  // call to action that would only produce a rejection.
  if (!ownership.claimable) return null;

  return (
    <div className="mt-4 border-l-2 border-l-accent border-y border-r border-border bg-accent/[0.06]">
      <div className="p-4">
        <h2 className="mb-2 flex items-center gap-2 font-ui text-[11px] font-bold uppercase tracking-[0.12em]">
          <ShieldQuestion className="h-3.5 w-3.5" aria-hidden />
          Is this your business?
        </h2>
        <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
          Claim it to keep the details accurate and add hours, photos and a description. Every
          claim is verified before approval.
        </p>
        <Link
          href={`/directory/claim/${businessId}`}
          className="inline-flex w-full items-center justify-center border border-foreground px-4 py-2.5 font-ui text-sm font-bold transition-colors hover:bg-foreground hover:text-background"
        >
          Claim this listing
        </Link>
      </div>
    </div>
  );
}
