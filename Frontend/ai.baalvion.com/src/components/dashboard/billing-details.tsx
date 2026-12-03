'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import { Button, ErrorState, Field, Input, Textarea, useToast } from '@/components/ui';

interface Profile { legalName: string | null; gstin: string | null; address: string | null; stateCode: string | null }

export function BillingDetails() {
  const toast = useToast();
  const [p, setP] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api.get<Profile>('/billing/profile').then((r) => r.ok && setP(r.data)); }, []);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const r = await api.put<Profile>('/billing/profile', {
      legalName: String(f.get('legalName') ?? ''), gstin: String(f.get('gstin') ?? '').trim(), address: String(f.get('address') ?? ''),
    });
    setBusy(false);
    if (!r.ok) return setError(Object.values(r.error.details).flat().join(' ') || r.error.message);
    setP(r.data);
    toast('ok', 'Billing details saved. They appear on new receipts.');
  }

  if (!p) return null;
  return (
    <form onSubmit={save} className="card space-y-4 p-6">
      <div>
        <h2 className="heading text-base">Billing details</h2>
        <p className="mt-1 text-sm text-muted">Optional. Shown on your receipts. Businesses registered for GST can add their GSTIN.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name or business name" htmlFor="b-name"><Input id="b-name" name="legalName" defaultValue={p.legalName ?? ''} maxLength={200} /></Field>
        <Field label="GSTIN" htmlFor="b-gstin" hint="15 characters, e.g. 27AAPFU0939F1ZV"><Input id="b-gstin" name="gstin" defaultValue={p.gstin ?? ''} maxLength={15} className="uppercase" /></Field>
      </div>
      <Field label="Billing address" htmlFor="b-addr"><Textarea id="b-addr" name="address" defaultValue={p.address ?? ''} maxLength={500} rows={3} /></Field>
      {error && <ErrorState title="Not saved" message={error} />}
      <Button type="submit" variant="secondary" loading={busy}>Save billing details</Button>
    </form>
  );
}
