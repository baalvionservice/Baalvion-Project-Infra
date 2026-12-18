'use client';

/**
 * @file company-details.tsx
 * @description Asks a company for its name and contact email the first time, so it can be found, invited
 * to orders and emailed about requests. Shows nothing once that is done, except when the entry is not active.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { journeyService, type CompanyInput } from '@/services/journey-service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/dashboard/dashboard-kit';

function CompanyForm({ onSaved }: { onSaved: () => void }) {
  const [f, setF] = useState<CompanyInput>({ name: '', contactEmail: '', country: '', registrationNumber: '' });
  const set = (k: keyof CompanyInput) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const save = useMutation({ mutationFn: () => journeyService.saveCompany(f), onSuccess: onSaved });

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1"><label htmlFor="co-name" className="text-sm font-medium">Company name</label><Input id="co-name" required minLength={2} maxLength={255} value={f.name} onChange={set('name')} className="min-h-11" /></div>
        <div className="space-y-1"><label htmlFor="co-email" className="text-sm font-medium">Email for requests</label><Input id="co-email" type="email" required maxLength={255} value={f.contactEmail} onChange={set('contactEmail')} className="min-h-11" /></div>
        <div className="space-y-1"><label htmlFor="co-country" className="text-sm font-medium">Country (optional)</label><Input id="co-country" maxLength={100} value={f.country} onChange={set('country')} className="min-h-11" /></div>
        <div className="space-y-1"><label htmlFor="co-reg" className="text-sm font-medium">Registration or licence number (optional)</label><Input id="co-reg" maxLength={100} value={f.registrationNumber} onChange={set('registrationNumber')} className="min-h-11" /></div>
      </div>
      {save.isError && <p role="alert" className="text-sm text-destructive">{(save.error as Error).message}</p>}
      <Button type="submit" className="min-h-11" disabled={save.isPending}>{save.isPending && <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" />} Save company details</Button>
    </form>
  );
}

export function CompanyDetails({ onSaved }: { onSaved?: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['my-company'], queryFn: () => journeyService.myCompany(), retry: 1, staleTime: 60_000 });
  const data = q.data;
  if (!data || !data.canBeListed) return null;

  if (data.record) {
    if (data.record.status === 'active') return null;
    return (
      <Panel title="Your company is not active" description={`Your company entry is ${data.record.status}, so you cannot receive or answer requests. Contact support.`}>
        <p className="text-sm text-muted-foreground">{data.record.name}</p>
      </Panel>
    );
  }

  return (
    <Panel title="Add your company details" description="Needed once, so that traders can reach you and you get emails about requests.">
      {data.canEdit
        ? <CompanyForm onSaved={() => { void qc.invalidateQueries({ queryKey: ['my-company'] }); onSaved?.(); }} />
        : <p className="text-sm">Ask an owner or admin of your company to add the details.</p>}
    </Panel>
  );
}
