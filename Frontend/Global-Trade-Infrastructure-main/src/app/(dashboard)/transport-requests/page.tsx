'use client';

/**
 * @file transport-requests/page.tsx
 * @description The inbox of a logistics company: requests for a truck or a container that it can price,
 * requests sent to it, and the ones it has won. Until it wins, a request shows the city, the goods, the
 * weight and the dates, but not the street address or who is asking.
 */
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Truck } from 'lucide-react';
import { journeyService, type PartnerRequest } from '@/services/journey-service';
import { moneyText, statusLabel, transportSummary } from '@/lib/journey-labels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { CompanyDetails } from '@/components/journey/company-details';
import { EmptyState, InlineError, PageHeader, Panel, PanelSkeleton } from '@/components/dashboard/dashboard-kit';

const today = () => new Date().toISOString().slice(0, 10);

function QuoteForm({ r, onDone }: { r: PartnerRequest; onDone: () => void }) {
  const [price, setPrice] = useState(r.quote?.price ?? '');
  const [currency, setCurrency] = useState(r.quote?.currency ?? 'USD');
  const [validUntil, setValidUntil] = useState(r.quote?.validUntil ?? '');
  const [note, setNote] = useState(r.quote?.note ?? '');
  const send = useMutation({ mutationFn: () => journeyService.submitQuote(r.id, { price: price.trim(), currency: currency.trim().toUpperCase(), validUntil: validUntil || undefined, note: note.trim() || undefined }), onSuccess: onDone });
  const decline = useMutation({ mutationFn: () => journeyService.declineRequest(r.id), onSuccess: onDone });
  const err = (send.error || decline.error) as Error | null;

  return (
    <form className="mt-3 space-y-3 rounded-md bg-muted/40 p-3" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <div className="grid gap-3 sm:grid-cols-[1fr_6rem_1fr]">
        <div className="space-y-1"><label htmlFor={`price-${r.id}`} className="text-sm font-medium">Your price for the whole job</label><Input id={`price-${r.id}`} required inputMode="decimal" pattern="\d{1,12}(\.\d{1,2})?" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="1850.50" className="min-h-11" /></div>
        <div className="space-y-1"><label htmlFor={`cur-${r.id}`} className="text-sm font-medium">Currency</label><Input id={`cur-${r.id}`} required minLength={3} maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value)} className="min-h-11 uppercase" /></div>
        <div className="space-y-1"><label htmlFor={`until-${r.id}`} className="text-sm font-medium">Price valid until</label><Input id={`until-${r.id}`} type="date" min={today()} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="min-h-11" /></div>
      </div>
      <div className="space-y-1"><label htmlFor={`note-${r.id}`} className="text-sm font-medium">What the price includes (optional)</label><Input id={`note-${r.id}`} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: port gate fees included" className="min-h-11" /></div>
      {err && <p role="alert" className="text-sm text-destructive">{err.message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" disabled={send.isPending}>{send.isPending && <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" />}{r.quote?.status === 'submitted' ? 'Update my price' : 'Send my price'}</Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={decline.isPending} onClick={() => decline.mutate()}>Decline</Button>
      </div>
    </form>
  );
}

function Row({ r, onChanged }: { r: PartnerRequest; onChanged: () => void }) {
  const [quoting, setQuoting] = useState(false);
  const canQuote = r.status === 'open' && !r.awardedToMe && r.quote?.status !== 'accepted';
  return (
    <li className="rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{transportSummary(r)}</h3>
          {r.kind === 'customs'
            ? <p className="text-sm text-muted-foreground">{r.cargo}{r.hsCode ? ` · HS ${r.hsCode}` : ''}</p>
            : <p className="text-sm text-muted-foreground">{r.cargo} · {r.weightKg ? `${Number(r.weightKg).toLocaleString()} kg` : ''} · from {r.pickupCity}, {r.pickupCountry}{r.deliverTo ? ` to ${r.deliverTo}` : ''} · ready {r.readyDate}</p>}
        </div>
        <span className={cn('text-sm font-medium', r.awardedToMe && 'text-emerald-700 dark:text-emerald-300')}>
          {r.awardedToMe ? 'You won this job' : r.quote?.status === 'declined' ? 'You declined' : r.status !== 'open' ? statusLabel(r.status) : r.quote?.status === 'submitted' ? 'Price sent' : r.sentToMe ? 'Sent to you' : 'Open'}
        </span>
      </div>
      {r.quote?.status === 'submitted' && <p className="mt-1 text-sm">Your price: <strong>{moneyText(r.quote.price, r.quote.currency)}</strong>{r.quote.validUntil ? ` · valid until ${r.quote.validUntil}` : ''}</p>}
      {r.awardedToMe && (
        <div className="mt-2 space-y-1 text-sm">
          {r.kind !== 'customs' && <p><strong>Pickup address:</strong> {r.pickupAddress}</p>}
          {r.notes && <p><strong>Notes:</strong> {r.notes}</p>}
          {r.journeyId && <Button asChild variant="outline" size="sm" className="mt-1 min-h-11"><Link href={`/journeys/${r.journeyId}`}>Open the order</Link></Button>}
        </div>
      )}
      {canQuote && !quoting && r.quote?.status !== 'declined' && <Button type="button" size="sm" className="mt-3 min-h-11" onClick={() => setQuoting(true)}>{r.quote?.status === 'submitted' ? 'Change my price' : 'Send a price'}</Button>}
      {canQuote && r.quote?.status === 'declined' && !quoting && <Button type="button" size="sm" variant="outline" className="mt-3 min-h-11" onClick={() => setQuoting(true)}>Send a price after all</Button>}
      {canQuote && quoting && <QuoteForm r={r} onDone={() => { setQuoting(false); onChanged(); }} />}
    </li>
  );
}

export default function TransportRequestsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['transport-inbox'], queryFn: () => journeyService.partnerInbox(), retry: 1, staleTime: 10_000, refetchInterval: 30_000 });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['transport-inbox'] });
  const items = q.data?.requests ?? [];
  const won = items.filter((r) => r.awardedToMe);
  const rest = items.filter((r) => !r.awardedToMe);
  const forbidden = q.isError && /logistics company|customs broker|cannot answer/i.test((q.error as Error)?.message || '');

  return (
    <main id="transport-requests" className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-6">
      <PageHeader title="Partner requests" description="Trucks, containers and customs clearance that traders need. Send a price, and if you win you are added to the order." />
      <CompanyDetails onSaved={refresh} />
      {q.isLoading && <PanelSkeleton rows={4} />}
      {forbidden && <EmptyState icon={Truck} title="This page is for logistics companies and customs brokers" description="Only an active logistics company, customs broker or trade agent can answer these requests." />}
      {q.isError && !forbidden && <InlineError message="We couldn't load the requests." onRetry={() => void q.refetch()} />}
      {q.data && items.length === 0 && <EmptyState icon={Truck} title="No requests right now" description="New requests from traders appear here. Check back soon." />}
      {won.length > 0 && <Panel title="Jobs you won"><ul className="space-y-3">{won.map((r) => <Row key={r.id} r={r} onChanged={refresh} />)}</ul></Panel>}
      {rest.length > 0 && <Panel title="Requests you can answer" description="The street address and the trader's name are shown only to the company that wins."><ul className="space-y-3">{rest.map((r) => <Row key={r.id} r={r} onChanged={refresh} />)}</ul></Panel>}
    </main>
  );
}
