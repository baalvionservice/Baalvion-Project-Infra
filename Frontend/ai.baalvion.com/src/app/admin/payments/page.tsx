'use client';

import { useState } from 'react';
import { api } from '@/lib/api/client';
import { download } from '@/lib/download';
import { ExportButton } from '@/components/admin/export-button';
import { PaymentSetup } from '@/components/admin/payment-setup';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td } from '@/components/admin/table';
import { date, money } from '@/lib/format';
import { Badge, Button, ErrorState, LoadingState, PageHeader, Select, useToast } from '@/components/ui';

interface Pay { id: string; user_id: string; purpose: string; provider_payment_id: string | null; amount_minor: number; currency: string; status: string; refunded_minor: number; credits_granted: number; failure_reason: string | null; created_at: string }
interface Sub { id: string; user_id: string; plan_code: string; provider_subscription_id: string; status: string; current_period_end: string | null; cancel_at_period_end: boolean }

export default function AdminPayments() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const pays = useAdmin<Pay[]>(`/payments${status ? `?status=${status}` : ''}`);
  const subs = useAdmin<Sub[]>('/subscriptions');

  async function refund(p: Pay) {
    const remaining = p.amount_minor - p.refunded_minor;
    const input = prompt(`Refund amount in paise (max ${remaining}). Leave empty for the full remaining amount.`, '');
    if (input === null) return;
    const reason = prompt('Reason (shown in the audit log):');
    if (!reason) return;
    const r = await api.post<{ creditsRevoked: number }>(`/admin/payments/${p.id}/refund`, { amountMinor: input ? Math.trunc(Number(input)) : undefined, reason });
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', `Refunded. ${r.data.creditsRevoked} unspent credits removed.`);
    void pays.reload();
  }

  return (
    <>
      <PageHeader eyebrow="Admin" title="Payments and refunds" actions={<ExportButton kind="payments" label="Export payments" />} />
      <PaymentSetup />
      <div className="mb-4"><Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto" aria-label="Filter by status"><option value="">All</option><option value="captured">Captured</option><option value="failed">Failed</option><option value="refunded">Refunded</option><option value="partially_refunded">Partially refunded</option><option value="created">Started, not paid</option></Select></div>
      {pays.error ? <ErrorState message={pays.error} /> : !pays.data ? <LoadingState rows={4} /> : (
        <Table head={['When', 'User', 'For', 'Amount', 'Status', 'Credits', '']} empty={!pays.data.length}>
          {pays.data.map((p) => (
            <tr key={p.id}>
              <Td className="text-muted">{date(p.created_at)}</Td>
              <Td className="font-mono text-xs">{p.user_id.slice(0, 8)}</Td>
              <Td>{p.purpose}<span className="block font-mono text-[0.7rem] text-muted">{p.provider_payment_id ?? '—'}</span></Td>
              <Td className="tabular-nums">{money(p.amount_minor, p.currency.trim())}{p.refunded_minor > 0 && <span className="block text-xs text-muted">−{money(p.refunded_minor, p.currency.trim())}</span>}</Td>
              <Td><Badge tone={p.status === 'captured' ? 'ok' : p.status === 'failed' ? 'danger' : 'warn'}>{p.status}</Badge>{p.failure_reason && <span className="block text-xs text-muted">{p.failure_reason}</span>}</Td>
              <Td className="tabular-nums">{p.credits_granted}</Td>
              <Td className="whitespace-nowrap">
                {['captured', 'partially_refunded', 'refunded'].includes(p.status) && (
                  <Button variant="ghost" size="sm" onClick={async () => { const r = await download(`/admin/payments/${p.id}/receipt`, 'receipt.pdf'); if (!r.ok) toast('error', r.message); }}>Receipt</Button>
                )}
                {(p.status === 'captured' || p.status === 'partially_refunded') && <Button variant="ghost" size="sm" onClick={() => refund(p)}>Refund</Button>}
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {subs.data && (
        <>
          <h2 className="heading mb-3 mt-10 text-lg">Subscriptions</h2>
          <Table head={['User', 'Plan', 'Status', 'Period end', 'Razorpay id']} empty={!subs.data.length}>
            {subs.data.map((s) => (
              <tr key={s.id}><Td className="font-mono text-xs">{s.user_id.slice(0, 8)}</Td><Td>{s.plan_code}</Td><Td>{s.status}{s.cancel_at_period_end && <Badge tone="warn" className="ml-1">cancelling</Badge>}</Td><Td className="text-muted">{s.current_period_end ? date(s.current_period_end) : '—'}</Td><Td className="font-mono text-xs text-muted">{s.provider_subscription_id}</Td></tr>
            ))}
          </Table>
        </>
      )}
    </>
  );
}
