'use client';

/**
 * @file order-rules.tsx
 * @description What the goods on this order need to leave one country and enter another: the rules we have
 * loaded for the product, each with the official page it comes from and the date we checked it. When no
 * rule is loaded for the product, it says so and sends the trader to a customs broker. It never guesses.
 */
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, ExternalLink, ScrollText } from 'lucide-react';
import { journeyService, type ProductRule, type RuleOnOrder } from '@/services/journey-service';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, Panel, PanelSkeleton } from '@/components/dashboard/dashboard-kit';

const KIND_LABEL: Record<ProductRule['kind'], string> = {
  document: 'Document', licence: 'Licence or registration', inspection: 'Inspection', restriction: 'Restriction', duty: 'Duty or tax', note: 'Note',
};

const ON_ORDER: Record<Exclude<RuleOnOrder, null>, { text: string; good: boolean }> = {
  verified: { text: 'On this order and verified', good: true },
  submitted: { text: 'On this order, waiting for review', good: true },
  rejected: { text: 'On this order but rejected', good: false },
  not_provided: { text: 'Not on this order yet', good: false },
};

function RuleRow({ r }: { r: ProductRule }) {
  const state = r.onOrder ? ON_ORDER[r.onOrder] : null;
  return (
    <li className="rounded-lg border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{KIND_LABEL[r.kind]}</p>
          <h4 className="text-base font-semibold">{r.title}</h4>
        </div>
        {state && (
          <span className={cn('inline-flex items-center gap-1 text-sm font-medium', state.good ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300')}>
            {state.good ? <CheckCircle2 aria-hidden className="h-4 w-4" /> : <CircleAlert aria-hidden className="h-4 w-4" />} {state.text}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm">{r.detail}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        Source: <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">{r.sourceName}<ExternalLink aria-hidden className="h-3 w-3" /></a> · checked {r.checkedOn}
      </p>
    </li>
  );
}

export function OrderRules({ journeyId }: { journeyId: string }) {
  const q = useQuery({ queryKey: ['journeys', journeyId, 'product-rules'], queryFn: () => journeyService.productRules(journeyId), retry: 1, staleTime: 60_000, enabled: !!journeyId });
  const d = q.data;
  if (d && !d.crossBorder) return null;

  return (
    <Panel title="What this product needs" description="Rules for the goods on this order, from official government pages. Always confirm with your customs broker before you file.">
      {q.isLoading && <PanelSkeleton rows={2} />}
      {q.isError && <InlineError message="We couldn't load the product rules." onRetry={() => void q.refetch()} />}
      {d && !d.covered && (
        <EmptyState
          icon={ScrollText}
          title={d.reason === 'no_hs_code' ? 'No HS code on this order' : 'No verified rules loaded for this product yet'}
          description={d.reason === 'no_hs_code' ? 'Rules are matched by HS code, and this order does not have one.' : 'We only show rules we have checked against an official page. Ask your customs broker what this product needs.'}
        />
      )}
      {d && d.covered && (
        <div className="space-y-5">
          {d.export.length > 0 && (
            <section aria-label={`Leaving ${d.origin}`}>
              <h3 className="mb-2 text-sm font-semibold">Leaving {d.origin} (export)</h3>
              <ul className="space-y-2">{d.export.map((r) => <RuleRow key={r.id} r={r} />)}</ul>
            </section>
          )}
          {d.import.length > 0 && (
            <section aria-label={`Entering ${d.destination}`}>
              <h3 className="mb-2 text-sm font-semibold">Entering {d.destination} (import)</h3>
              <ul className="space-y-2">{d.import.map((r) => <RuleRow key={r.id} r={r} />)}</ul>
            </section>
          )}
          {(d.export.length === 0 || d.import.length === 0) && (
            <p className="text-sm text-muted-foreground">
              No verified rules are loaded for {d.export.length === 0 ? `leaving ${d.origin}` : `entering ${d.destination}`} yet. Ask your customs broker about that side.
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
