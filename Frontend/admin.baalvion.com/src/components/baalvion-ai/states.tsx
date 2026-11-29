'use client';

import Link from 'next/link';
import { AlertTriangle, ShieldOff } from 'lucide-react';
import { isForbidden } from '@/lib/queries/baalvion-ai.queries';

/** The two ways the summary can be unavailable, said plainly. */
export function BaalvionAiUnavailable({ error, compact }: { error: unknown; compact?: boolean }) {
  if (isForbidden(error)) {
    return (
      <div className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          You have no Baalvion AI role.{!compact && <> A staff admin can grant one in{' '}<Link href="/people" className="underline underline-offset-2">People</Link> (business &ldquo;Baalvion AI&rdquo;).</>}
        </span>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2 text-xs text-destructive">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>Baalvion AI is not reachable right now.</span>
    </div>
  );
}
