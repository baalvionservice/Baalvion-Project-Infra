'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { SupportPanel } from '@/components/admin/support-panel';
import { Table, Td } from '@/components/admin/table';
import { date, money } from '@/lib/format';
import { Badge, Button, ErrorState, Field, Input, LoadingState, PageHeader, Select, Stat, useToast } from '@/components/ui';

const CONSOLE = process.env.NEXT_PUBLIC_GROUP_CONSOLE_URL ?? 'https://admin.baalvion.com';

interface Detail {
  user: { id: string; subject: string; status: string; createdAt: string };
  wallet: { available: number; held: number; bySource: Record<string, number> };
  jobs: { id: string; model_id: string; status: string; estimated_credits: number; charged_credits: number | null; error_code: string | null; created_at: string }[];
  payments: { id: string; purpose: string; amount_minor: number; currency: string; status: string; credits_granted: number; created_at: string }[];
  ledger: { id: number; entry_type: string; amount: number; balance_after: number; reason: string; created_at: string }[];
}

export default function AdminUser() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { data, error, reload } = useAdmin<Detail>(`/users/${id}`);
  const [busy, setBusy] = useState<string | null>(null);

  async function adjust(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const validDays = Number(f.get('validDays')) || undefined;
    setBusy('credits');
    const r = await api.post(`/admin/users/${id}/credits`, { delta: Math.trunc(Number(f.get('delta'))), reason: String(f.get('reason')), idempotencyKey: crypto.randomUUID(), validDays });
    setBusy(null);
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', 'Credits adjusted.');
    form.reset();
    void reload();
  }

  async function setStatus(status: string) {
    const reason = prompt(`Reason for setting this account to ${status.toLowerCase()}:`);
    if (!reason) return;
    const r = await api.post(`/admin/users/${id}/status`, { status, reason });
    if (!r.ok) return toast('error', r.error.message);
    void reload();
  }


  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState rows={4} />;
  return (
    <>
      <PageHeader eyebrow="User" title={data.user.id} description={`Platform subject ${data.user.subject} · joined ${date(data.user.createdAt)}`}
        actions={data.user.status === 'ACTIVE' ? <Button variant="danger" size="sm" onClick={() => setStatus('SUSPENDED')}>Suspend</Button> : <Button variant="secondary" size="sm" onClick={() => setStatus('ACTIVE')}>Reactivate</Button>} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Available credits" value={data.wallet.available.toLocaleString('en-IN')} hint={`${data.wallet.held} held`} />
        <Stat label="Status" value={<Badge tone={data.user.status === 'ACTIVE' ? 'ok' : 'danger'}>{data.user.status}</Badge>} />
        <div className="card p-5">
          <p className="eyebrow mb-2">Staff access</p>
          <p className="text-sm text-muted">Staff roles are granted centrally in <a href={`${CONSOLE}/people`} className="text-foreground underline underline-offset-2" target="_blank" rel="noreferrer">admin.baalvion.com → People</a>, business &ldquo;Baalvion AI&rdquo;.</p>
        </div>
      </div>

      <form onSubmit={adjust} className="card mt-6 grid gap-3 p-5 sm:grid-cols-[8rem_1fr_9rem_auto] sm:items-end">
        <Field label="Credits (+/−)" htmlFor="delta"><Input id="delta" name="delta" type="number" required step={1} /></Field>
        <Field label="Reason (logged)" htmlFor="reason"><Input id="reason" name="reason" required minLength={3} maxLength={500} /></Field>
        <Field label="Expires" htmlFor="validDays">
          <Select id="validDays" name="validDays" defaultValue="">
            <option value="">Never</option><option value="30">30 days</option><option value="90">90 days</option><option value="365">1 year</option>
          </Select>
        </Field>
        <Button type="submit" loading={busy === 'credits'}>Apply</Button>
      </form>

      <h2 className="heading mb-3 mt-8 text-lg">Ledger</h2>
      <Table head={['When', 'Type', 'Change', 'Balance', 'Reason']} empty={!data.ledger.length}>
        {data.ledger.map((l) => <tr key={l.id}><Td className="text-muted">{date(l.created_at)}</Td><Td>{l.entry_type}</Td><Td className="tabular-nums">{l.amount}</Td><Td className="tabular-nums">{l.balance_after}</Td><Td>{l.reason}</Td></tr>)}
      </Table>

      <h2 className="heading mb-3 mt-8 text-lg">Payments</h2>
      <Table head={['When', 'For', 'Amount', 'Status', 'Credits']} empty={!data.payments.length}>
        {data.payments.map((p) => <tr key={p.id}><Td className="text-muted">{date(p.created_at)}</Td><Td>{p.purpose}</Td><Td className="tabular-nums">{money(p.amount_minor, p.currency.trim())}</Td><Td>{p.status}</Td><Td>{p.credits_granted}</Td></tr>)}
      </Table>

      <h2 className="heading mb-3 mt-8 text-lg">Recent generations</h2>
      <Table head={['When', 'Model', 'Status', 'Credits']} empty={!data.jobs.length}>
        {data.jobs.map((j) => <tr key={j.id}><Td className="text-muted">{date(j.created_at)}</Td><Td>{j.model_id}</Td><Td>{j.status}{j.error_code && <span className="text-xs text-danger"> · {j.error_code}</span>}</Td><Td className="tabular-nums">{j.charged_credits ?? `${j.estimated_credits} held`}</Td></tr>)}
      </Table>

      <SupportPanel userId={id} />
    </>
  );
}
