import Link from 'next/link';
import { BadgeCheck, ShieldQuestion, Settings2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import type { BusinessOwnership } from '@/lib/directory/types';

/**
 * Ownership panel: claim, manage, or "already claimed".
 *
 * The wording here is doing real work. "Claimed" and "Verified" are different facts and are
 * never merged into one badge:
 *
 *   - a provider supplying rich data means only that a vendor described this business;
 *   - "Claimed" means someone asserted ownership AND a reviewer approved it;
 *   - "Verified" is set by that same review, and by nothing else.
 *
 * So this component never says "Verified" on the strength of data quality, and never implies
 * the platform checked something it did not.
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
  // The viewer owns this listing: offer management, not a claim form.
  if (ownership.viewerIsOwner) {
    return (
      <Card className="mt-4 p-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <Settings2 className="h-4 w-4" aria-hidden />
          Your listing
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">
          You have an approved claim on {businessName}. You can keep its details up to date.
        </p>
        <Link
          href={`/directory/manage/${businessId}`}
          className="inline-flex rounded-md bg-foreground px-3 py-2 text-sm font-medium text-background hover:opacity-90"
        >
          Manage this listing
        </Link>
      </Card>
    );
  }

  if (ownership.isClaimed) {
    return (
      <Card className="mt-4 p-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <BadgeCheck className="h-4 w-4 text-emerald-600" aria-hidden />
          Claimed listing
        </h2>
        <p className="text-sm text-muted-foreground">
          {/* Precise: the owner verified their relationship to the business. It is not a
              statement about the quality, legitimacy or safety of the business itself. */}
          The owner of this business has verified their listing with us.
        </p>
      </Card>
    );
  }

  // Not claimable (inactive, or flagged as a duplicate): say nothing rather than offer a CTA
  // that would only produce a rejection.
  if (!ownership.claimable) return null;

  return (
    <Card className="mt-4 p-5">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        <ShieldQuestion className="h-4 w-4" aria-hidden />
        Is this your business?
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Claim {businessName} to confirm its details and keep them up to date. We verify every
        claim before approving it.
      </p>
      <Link
        href={`/directory/claim/${businessId}`}
        className="inline-flex rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted"
      >
        Claim this listing
      </Link>
    </Card>
  );
}
