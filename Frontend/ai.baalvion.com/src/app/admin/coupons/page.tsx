'use client';

import { useState } from 'react';
import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td } from '@/components/admin/table';
import { date } from '@/lib/format';
import { Button, ErrorState, Field, Input, LoadingState, PageHeader, useToast } from '@/components/ui';

interface C { code: string; credits: number; valid_days: number | null; max_redemptions: number | null; redeemed_count: number; expires_at: string | null; active: boolean; created_at: string }

export default function AdminCoupons() {
  const toast = useToast();
  const { data, error, reload } = useAdmin<C[]>('/coupons');
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const opt = (k: string) => (f.get(k) ? Math.trunc(Number(f.get(k))) : undefined);
    setBusy(true);
    const r = await api.post('/admin/coupons', {
      code: String(f.get('code')).toUpperCase(), credits: Math.trunc(Number(f.get('credits'))), validDays: opt('validDays'), maxRedemptions: opt('max'),
      expiresAt: f.get('expires') ? new Date(String(f.get('expires'))).toISOString() : undefined,
    });
    setBusy(false);
    if (!r.ok) return toast('error', r.error.message);
    form.reset();
    void reload();
  }
  async function toggle(c: C) {
    const r = await api.post(`/admin/coupons/${c.code}/active`, { active: !c.active });
    if (!r.ok) return toast('error', r.error.message);
    void reload();
  }

  return (
    <>
      <PageHeader eyebrow="Admin" title="Coupons and promotional credits" />
      <form onSubmit={create} className="card mb-8 grid gap-3 p-5 sm:grid-cols-3 lg:grid-cols-6 lg:items-end">
        <Field label="Code" htmlFor="cc"><Input id="cc" name="code" required pattern="[A-Za-z0-9_\-]{3,40}" /></Field>
        <Field label="Credits" htmlFor="cr"><Input id="cr" name="credits" type="number" min={1} required /></Field>
        <Field label="Valid days" htmlFor="cv"><Input id="cv" name="validDays" type="number" min={1} placeholder="30" /></Field>
        <Field label="Max uses" htmlFor="cm"><Input id="cm" name="max" type="number" min={1} placeholder="∞" /></Field>
        <Field label="Code expires" htmlFor="ce"><Input id="ce" name="expires" type="date" /></Field>
        <Button type="submit" loading={busy}>Create</Button>
      </form>
      {error ? <ErrorState message={error} /> : !data ? <LoadingState rows={3} /> : (
        <Table head={['Code', 'Credits', 'Used', 'Credit validity', 'Code expires', 'Active']} empty={!data.length}>
          {data.map((c) => (
            <tr key={c.code}>
              <Td className="font-mono">{c.code}</Td><Td>{c.credits}</Td><Td>{c.redeemed_count}{c.max_redemptions ? ` / ${c.max_redemptions}` : ''}</Td>
              <Td>{c.valid_days ? `${c.valid_days} days` : 'default'}</Td><Td className="text-muted">{c.expires_at ? date(c.expires_at) : 'never'}</Td>
              <Td><input type="checkbox" checked={c.active} onChange={() => toggle(c)} className="h-4 w-4 accent-[hsl(var(--accent))]" aria-label={`${c.code} active`} /></Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
