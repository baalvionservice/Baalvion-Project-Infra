'use client';

/**
 * @file order-transport.tsx
 * @description Ask for a truck or a container for one order, see the prices logistics companies send
 * back, and choose one. Choosing a company adds it to the order as its freight forwarder. The request
 * goes to every active logistics company; its street address is shown only to the one that wins.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Truck } from 'lucide-react';
import { journeyService, type OrderTransportRequest, type TransportRequestInput, type TransportService } from '@/services/journey-service';
import { CONTAINER_LABEL, TRANSPORT_SERVICE_LABEL, TRUCK_LABEL, moneyText, statusLabel, transportSummary } from '@/lib/journey-labels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, Panel, PanelSkeleton } from '@/components/dashboard/dashboard-kit';

const today = () => new Date().toISOString().slice(0, 10);
const selectClass = 'flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm';

export function RequestCard({ r, journeyId, onChanged }: { r: OrderTransportRequest; journeyId: string; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const accept = useMutation({ mutationFn: (quoteId: string) => journeyService.acceptQuote(journeyId, r.id, quoteId), onSuccess: onChanged, onError: (e: Error) => setError(e.message) });
  const cancel = useMutation({ mutationFn: () => journeyService.cancelTransport(journeyId, r.id), onSuccess: onChanged, onError: (e: Error) => setError(e.message) });
  const open = r.status === 'open';

  return (
    <li className="rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{transportSummary(r)}</h3>
          {r.kind === 'customs'
            ? <p className="text-sm text-muted-foreground">{r.cargo}{r.hsCode ? ` · HS ${r.hsCode}` : ''}</p>
            : <p className="text-sm text-muted-foreground">{r.cargo} · {r.weightKg ? `${Number(r.weightKg).toLocaleString()} kg` : ''} · from {r.pickupCity}, {r.pickupCountry}{r.deliverTo ? ` to ${r.deliverTo}` : ''} · ready {r.readyDate}</p>}
        </div>
        <span className={cn('text-sm font-medium', r.status === 'awarded' && 'text-emerald-700 dark:text-emerald-300', r.status === 'cancelled' && 'text-muted-foreground')}>{statusLabel(r.status)}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Sent to {r.sentTo}{r.targetName ? ` (${r.targetName})` : ''}.</p>

      {r.quotes.length === 0 && open && <p className="mt-3 text-sm">No prices yet. They appear here when a {r.kind === 'customs' ? 'customs broker' : 'logistics company'} answers.{r.declinedCount > 0 ? ` ${r.declinedCount} declined.` : ''}</p>}
      {r.quotes.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label="Prices received">
          {r.quotes.map((q) => (
            <li key={q.id} className={cn('flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm', q.status === 'accepted' && 'ring-1 ring-emerald-600/50')}>
              <div className="min-w-0">
                <p className="font-medium">{moneyText(q.price, q.currency)} <span className="font-normal text-muted-foreground">· {q.partnerName || (r.kind === 'customs' ? 'Customs broker' : 'Logistics company')}</span></p>
                {(q.validUntil || q.note) && <p className="text-muted-foreground">{q.validUntil ? `Valid until ${q.validUntil}. ` : ''}{q.note}</p>}
              </div>
              {open && q.status === 'submitted' && (
                <Button type="button" size="sm" className="min-h-11" disabled={accept.isPending} onClick={() => { setError(null); accept.mutate(q.id); }}>
                  {accept.isPending ? <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 aria-hidden className="mr-2 h-4 w-4" />} Choose this one
                </Button>
              )}
              {q.status === 'accepted' && <span className="font-medium text-emerald-700 dark:text-emerald-300">Chosen. Added to this order.</span>}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="mt-3">
          <Button type="button" variant="ghost" size="sm" className="min-h-11" disabled={cancel.isPending} onClick={() => { setError(null); cancel.mutate(); }}>Cancel this request</Button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </li>
  );
}

function RequestForm({ journeyId, origin, onSent }: { journeyId: string; origin: string | null; onSent: () => void }) {
  const [service, setService] = useState<TransportService>('container_booking');
  const [f, setF] = useState({ containerType: '40HC', containerCount: '1', truckType: '', pickupAddress: '', pickupCity: '', pickupCountry: origin || '', deliverTo: '', cargo: '', weightKg: '', readyDate: '', notes: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const wantsContainer = service !== 'truck_pickup';
  const wantsTruck = service !== 'container_booking';

  const send = useMutation({
    mutationFn: () => {
      const input: TransportRequestInput = {
        service, pickupAddress: f.pickupAddress.trim(), pickupCity: f.pickupCity.trim(), pickupCountry: f.pickupCountry.trim().toUpperCase(),
        deliverTo: f.deliverTo.trim() || undefined, cargo: f.cargo.trim(), weightKg: Number(f.weightKg), readyDate: f.readyDate, notes: f.notes.trim() || undefined,
        ...(wantsContainer ? { containerType: f.containerType, containerCount: Number(f.containerCount) } : {}),
        ...(wantsTruck && f.truckType ? { truckType: f.truckType } : {}),
      };
      return journeyService.requestTransport(journeyId, input);
    },
    onSuccess: () => { setF((p) => ({ ...p, pickupAddress: '', deliverTo: '', cargo: '', weightKg: '', notes: '' })); onSent(); },
  });

  return (
    <form className="space-y-3 rounded-lg border bg-muted/30 p-4" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <h3 className="text-base font-semibold">Ask for a truck or a container</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="tr-service" className="text-sm font-medium">What do you need?</label>
          <select id="tr-service" className={selectClass} value={service} onChange={(e) => setService(e.target.value as TransportService)}>
            {Object.entries(TRANSPORT_SERVICE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {wantsContainer && (
          <div className="grid grid-cols-[1fr_6rem] gap-2">
            <div className="space-y-1">
              <label htmlFor="tr-ctype" className="text-sm font-medium">Container type</label>
              <select id="tr-ctype" className={selectClass} value={f.containerType} onChange={set('containerType')}>
                {Object.entries(CONTAINER_LABEL).map(([k, v]) => <option key={k} value={k}>{k} · {v}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="tr-ccount" className="text-sm font-medium">How many</label>
              <Input id="tr-ccount" type="number" min={1} max={100} required value={f.containerCount} onChange={set('containerCount')} className="min-h-11" />
            </div>
          </div>
        )}
        {wantsTruck && (
          <div className="space-y-1">
            <label htmlFor="tr-truck" className="text-sm font-medium">Truck type (optional)</label>
            <select id="tr-truck" className={selectClass} value={f.truckType} onChange={set('truckType')}>
              <option value="">Any</option>
              {Object.entries(TRUCK_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor="tr-address" className="text-sm font-medium">Pickup address</label>
        <Input id="tr-address" required minLength={5} maxLength={500} value={f.pickupAddress} onChange={set('pickupAddress')} placeholder="Street, area, pin code" className="min-h-11" />
        <p className="text-xs text-muted-foreground">Only the company you choose sees the street address.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1"><label htmlFor="tr-city" className="text-sm font-medium">Pickup city</label><Input id="tr-city" required maxLength={120} value={f.pickupCity} onChange={set('pickupCity')} className="min-h-11" /></div>
        <div className="space-y-1"><label htmlFor="tr-country" className="text-sm font-medium">Country code</label><Input id="tr-country" required maxLength={2} minLength={2} value={f.pickupCountry} onChange={set('pickupCountry')} placeholder="IN" className="min-h-11 uppercase" /></div>
        <div className="space-y-1"><label htmlFor="tr-deliver" className="text-sm font-medium">Take it to (optional)</label><Input id="tr-deliver" maxLength={200} value={f.deliverTo} onChange={set('deliverTo')} placeholder="For example: Mundra Port" className="min-h-11" /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1 sm:col-span-2"><label htmlFor="tr-cargo" className="text-sm font-medium">What are the goods?</label><Input id="tr-cargo" required minLength={2} maxLength={300} value={f.cargo} onChange={set('cargo')} placeholder="Basmati rice, 25 kg bags" className="min-h-11" /></div>
        <div className="space-y-1"><label htmlFor="tr-weight" className="text-sm font-medium">Weight (kg)</label><Input id="tr-weight" type="number" required min={1} step="any" value={f.weightKg} onChange={set('weightKg')} className="min-h-11" /></div>
      </div>
      <div className="space-y-1 sm:max-w-xs"><label htmlFor="tr-ready" className="text-sm font-medium">Goods ready on</label><Input id="tr-ready" type="date" required min={today()} value={f.readyDate} onChange={set('readyDate')} className="min-h-11" /></div>
      <div className="space-y-1"><label htmlFor="tr-notes" className="text-sm font-medium">Notes (optional)</label><Textarea id="tr-notes" rows={2} maxLength={1000} value={f.notes} onChange={set('notes')} placeholder="Gate pass, loading hours, contact on site" /></div>
      {send.isError && <p role="alert" className="text-sm text-destructive">{(send.error as Error).message}</p>}
      <Button type="submit" className="min-h-11" disabled={send.isPending}>{send.isPending && <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" />} Send to logistics companies</Button>
    </form>
  );
}

export function OrderTransport({ journeyId, origin }: { journeyId: string; origin: string | null }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['journeys', journeyId, 'transport'], queryFn: () => journeyService.transport(journeyId), retry: 1, staleTime: 10_000, refetchInterval: 30_000, enabled: !!journeyId });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'transport'] });
    void qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'detail'] });
    void qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'steps'] });
  };
  const mine = q.data ? q.data.requests.filter((r) => r.kind !== 'customs') : [];
  if (q.data && !q.data.canRequest && mine.length === 0) return null;

  return (
    <Panel title="Truck and container" description="Ask logistics companies for a price. Choose one and it joins this order as your freight forwarder.">
      {q.isLoading && <PanelSkeleton rows={2} />}
      {q.isError && <InlineError message="We couldn't load the transport requests." onRetry={() => void q.refetch()} />}
      {q.data && (
        <div className="space-y-4">
          {mine.length === 0
            ? <EmptyState icon={Truck} title="No transport requested yet" description="Fill in the form below to ask for a truck, a container or both." />
            : <ul className="space-y-3">{mine.map((r) => <RequestCard key={r.id} r={r} journeyId={journeyId} onChanged={refresh} />)}</ul>}
          {q.data.canRequest && <RequestForm journeyId={journeyId} origin={origin} onSent={refresh} />}
        </div>
      )}
    </Panel>
  );
}
