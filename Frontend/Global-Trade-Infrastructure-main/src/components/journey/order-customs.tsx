'use client';

/**
 * @file order-customs.tsx
 * @description Ask a customs broker to clear the goods in one country, see the prices that come back, and
 * choose one. Choosing a broker adds it to the order as its customs broker. The request goes to every
 * customs broker on Baalvion; who is asking is shown only to the one that wins.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileCheck2, Loader2 } from 'lucide-react';
import { journeyService, type CustomsRequestInput, type CustomsSide } from '@/services/journey-service';
import { CUSTOMS_SIDE_LABEL } from '@/lib/journey-labels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, InlineError, Panel, PanelSkeleton } from '@/components/dashboard/dashboard-kit';
import { RequestCard } from '@/components/journey/order-transport';

const selectClass = 'flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm';

function CustomsForm({ journeyId, origin, destination, commodity, hsCode, onSent }: { journeyId: string; origin: string | null; destination: string | null; commodity: string | null; hsCode: string | null; onSent: () => void }) {
  const [side, setSide] = useState<CustomsSide>('import');
  const [country, setCountry] = useState(destination || '');
  const [cargo, setCargo] = useState(commodity || '');
  const [hs, setHs] = useState(hsCode || '');
  const [notes, setNotes] = useState('');
  // Picking the side suggests the country the goods leave or enter; the trader can still change it.
  const pickSide = (v: CustomsSide) => { setSide(v); if (v === 'export' && origin) setCountry(origin); if (v === 'import' && destination) setCountry(destination); };

  const send = useMutation({
    mutationFn: () => {
      const input: CustomsRequestInput = { service: 'customs_clearance', customsSide: side, customsCountry: country.trim().toUpperCase(), cargo: cargo.trim(), hsCode: hs.trim() || undefined, notes: notes.trim() || undefined };
      return journeyService.requestTransport(journeyId, input);
    },
    onSuccess: () => { setNotes(''); onSent(); },
  });

  return (
    <form className="space-y-3 rounded-lg border bg-muted/30 p-4" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <h3 className="text-base font-semibold">Ask a customs broker</h3>
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <div className="space-y-1">
          <label htmlFor="cb-side" className="text-sm font-medium">What needs clearing?</label>
          <select id="cb-side" className={selectClass} value={side} onChange={(e) => pickSide(e.target.value as CustomsSide)}>
            {Object.entries(CUSTOMS_SIDE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="cb-country" className="text-sm font-medium">Country code</label>
          <Input id="cb-country" required minLength={2} maxLength={2} value={country} onChange={(e) => setCountry(e.target.value)} placeholder="AE" className="min-h-11 uppercase" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
        <div className="space-y-1">
          <label htmlFor="cb-cargo" className="text-sm font-medium">What are the goods?</label>
          <Input id="cb-cargo" required minLength={2} maxLength={300} value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Basmati rice, 25 kg bags" className="min-h-11" />
        </div>
        <div className="space-y-1">
          <label htmlFor="cb-hs" className="text-sm font-medium">HS code (optional)</label>
          <Input id="cb-hs" inputMode="numeric" maxLength={12} value={hs} onChange={(e) => setHs(e.target.value)} placeholder="1006.30" className="min-h-11" />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor="cb-notes" className="text-sm font-medium">Notes (optional)</label>
        <Textarea id="cb-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything the broker should know" />
      </div>
      {send.isError && <p role="alert" className="text-sm text-destructive">{(send.error as Error).message}</p>}
      <Button type="submit" className="min-h-11" disabled={send.isPending}>{send.isPending && <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" />} Send to customs brokers</Button>
    </form>
  );
}

export function OrderCustoms({ journeyId, origin, destination, commodity, hsCode }: { journeyId: string; origin: string | null; destination: string | null; commodity: string | null; hsCode: string | null }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['journeys', journeyId, 'transport'], queryFn: () => journeyService.transport(journeyId), retry: 1, staleTime: 10_000, refetchInterval: 30_000, enabled: !!journeyId });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'transport'] });
    void qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'detail'] });
    void qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'steps'] });
  };
  const mine = q.data ? q.data.requests.filter((r) => r.kind === 'customs') : [];
  const crossBorder = !!origin && !!destination && origin !== destination;
  if (!crossBorder) return null;
  if (q.data && !q.data.canRequest && mine.length === 0) return null;

  return (
    <Panel title="Customs broker" description="Ask a customs broker for a price to clear the goods. Choose one and it joins this order as your customs broker.">
      {q.isLoading && <PanelSkeleton rows={2} />}
      {q.isError && <InlineError message="We couldn't load the customs requests." onRetry={() => void q.refetch()} />}
      {q.data && (
        <div className="space-y-4">
          {mine.length === 0
            ? <EmptyState icon={FileCheck2} title="No customs broker asked yet" description="Fill in the form below to ask a customs broker for a price." />
            : <ul className="space-y-3">{mine.map((r) => <RequestCard key={r.id} r={{ ...r, pickupCity: r.pickupCity ?? '', pickupCountry: r.pickupCountry ?? '' }} journeyId={journeyId} onChanged={refresh} />)}</ul>}
          {q.data.canRequest && <CustomsForm journeyId={journeyId} origin={origin} destination={destination} commodity={commodity} hsCode={hsCode} onSent={refresh} />}
        </div>
      )}
    </Panel>
  );
}
