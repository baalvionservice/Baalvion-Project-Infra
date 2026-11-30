'use client';

import { CheckCircle2, XCircle } from 'lucide-react';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td, usd } from '@/components/admin/table';
import { money, relativeTime } from '@/lib/format';
import { BarChart, ErrorState, LoadingState, PageHeader, Stat } from '@/components/ui';
import { useIdentity } from '@/lib/auth/identity';

interface Overview { users: { total: number; new7d: number }; jobs: { last24h: number; active: number; failed24h: number }; revenue: { currency: string; net30dMinor: number; netAllMinor: number }; providerCost: { usdMicros30d: number }; subscriptions: { active: number } }
interface Health { balances: { provider: string; amount?: number | null; currency?: string; low?: boolean; threshold?: number; error?: string }[]; accountBlocked: { provider: string; count: number; last: string | null }[]; paymentSpine: { enabled: boolean; pending: number; oldest: string | null }; database: boolean; storage: string; providers: { name: string; configured: boolean; circuitOpen: boolean }[]; payments: { razorpay: boolean; webhooks: boolean }; providerWebhooks: boolean; queue: { status: string; n: number; oldest: string }[]; failingPaymentWebhooks: number | null; ledger: { balanced: boolean; mismatches: unknown[] } | null; automation: { workerSeenSecondsAgo: number | null; publishing: number; videoWaiting: number; schedules: number; accountsNeedingReconnect: number } | null }
interface Rev { day: string; purpose: string; grossMinor: number; refundedMinor: number; count: number }

const Check = ({ ok, label }: { ok: boolean; label: string }) => (
  <li className="flex items-center gap-2 text-sm">{ok ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <XCircle className="h-4 w-4 text-danger" />}{label}</li>
);

export default function AdminHome() {
  const o = useAdmin<Overview>('/overview');
  const h = useAdmin<Health>('/health');
  const roles = useIdentity().me?.roles ?? [];
  const has = (...r: string[]) => roles.includes('admin') || r.some((x) => roles.includes(x));
  const rev = useAdmin<Rev[]>(has('finance') ? '/revenue?days=30' : null);
  const usage = useAdmin<{ day: string; jobs: number; failed: number; credits: number; costUsdMicros: number; revenueMinor?: number }[]>(has('support', 'finance', 'moderator') ? '/usage?days=30' : null);
  if (o.error) return <ErrorState message={o.error} />;
  if (!o.data) return <LoadingState rows={4} />;
  const d = o.data;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Overview" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Users" value={d.users.total.toLocaleString('en-IN')} hint={`${d.users.new7d} new this week`} />
        <Stat label="Net revenue, 30 days" value={money(d.revenue.net30dMinor, 'INR')} hint={`${money(d.revenue.netAllMinor, 'INR')} all time`} />
        <Stat label="Provider cost, 30 days" value={usd(d.providerCost.usdMicros30d)} hint="From registry prices on finished jobs" />
        <Stat label="Generations, 24 h" value={d.jobs.last24h.toLocaleString('en-IN')} hint={`${d.jobs.active} running · ${d.jobs.failed24h} failed`} />
      </div>
      {usage.data && (
        <section className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="card p-5"><BarChart label="Generations per day" data={usage.data.map((u) => ({ day: u.day, value: u.jobs }))} /></div>
          <div className="card p-5"><BarChart label="Failed generations per day" tone="danger" data={usage.data.map((u) => ({ day: u.day, value: u.failed }))} /></div>
          {usage.data[0]?.revenueMinor !== undefined && (
            <div className="card p-5"><BarChart label="Net revenue per day" tone="ok" data={usage.data.map((u) => ({ day: u.day, value: Number(u.revenueMinor) }))} format={(n) => money(n, 'INR')} /></div>
          )}
          <div className="card p-5"><BarChart label="Provider spend per day" tone="iris" data={usage.data.map((u) => ({ day: u.day, value: Number(u.costUsdMicros) }))} format={(n) => usd(n)} /></div>
        </section>
      )}
      {h.data && (
        <section className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="card p-5">
            <h2 className="heading mb-3 text-base">System health</h2>
            <ul className="space-y-2">
              <Check ok={h.data.database} label="Database reachable" />
              {h.data.automation && <Check ok={h.data.automation.workerSeenSecondsAgo !== null && h.data.automation.workerSeenSecondsAgo <= 120} label={h.data.automation.workerSeenSecondsAgo === null ? 'The background worker has never reported' : h.data.automation.workerSeenSecondsAgo <= 120 ? 'Background worker running' : `Background worker not seen for ${Math.round(h.data.automation.workerSeenSecondsAgo / 60)} minutes`} />}
              {h.data.automation && <Check ok={!h.data.automation.accountsNeedingReconnect} label={`${h.data.automation.publishing} posts sending · ${h.data.automation.videoWaiting} video jobs · ${h.data.automation.schedules} schedules · ${h.data.automation.accountsNeedingReconnect} social accounts need reconnecting`} />}
              {h.data.accountBlocked.map((b) => (
                <Check key={b.provider} ok={false} label={`${b.provider} refused ${b.count} generations in the last hour: top up or check the key`} />
              ))}
              {h.data.balances.map((b) => (
                <Check key={b.provider} ok={!b.error && !b.low} label={b.error ? `Could not read the ${b.provider} balance` : `${b.provider} balance ${b.currency} ${b.amount}${b.low ? ` (below ${b.threshold}, top up soon)` : ''}`} />
              ))}
              {h.data.providers.map((p) => <Check key={p.name} ok={p.configured && !p.circuitOpen} label={`Provider ${p.name} ${p.circuitOpen ? 'paused after failures' : p.configured ? 'configured' : 'has no credentials'}`} />)}
              <Check ok={h.data.providerWebhooks} label={h.data.providerWebhooks ? 'Provider webhooks on' : 'Provider webhooks off; worker polls'} />
              <Check ok={h.data.payments.razorpay} label={h.data.payments.razorpay ? 'Razorpay keys set' : 'Razorpay keys missing'} />
              <Check ok={h.data.payments.webhooks} label={h.data.payments.webhooks ? 'Razorpay webhook secret set' : 'Razorpay webhook secret missing'} />
              <Check ok={h.data.storage === 's3'} label={`Storage driver: ${h.data.storage}`} />
              <Check ok={!h.data.failingPaymentWebhooks} label={`${h.data.failingPaymentWebhooks ?? 0} payment webhooks failing`} />
              {h.data.ledger && <Check ok={h.data.ledger.balanced} label={h.data.ledger.balanced ? 'Credit ledger and wallets agree' : 'Credit ledger and wallets disagree: see Finance'} />}
              <Check ok={h.data.paymentSpine.enabled && !h.data.paymentSpine.pending} label={!h.data.paymentSpine.enabled ? 'Group payment reporting off (PAYMENT_SPINE)' : h.data.paymentSpine.pending ? `${h.data.paymentSpine.pending} payments not yet in admin.baalvion.com` : 'All payments reported to admin.baalvion.com'} />
            </ul>
          </div>
          <div className="card p-5">
            <h2 className="heading mb-3 text-base">Queue</h2>
            {h.data.queue.length === 0 ? <p className="text-sm text-muted">Nothing queued or running.</p> : (
              <ul className="space-y-1 text-sm">{h.data.queue.map((q) => <li key={q.status} className="flex justify-between"><span className="capitalize">{q.status}</span><span className="text-muted">{q.n} · oldest {relativeTime(q.oldest)}</span></li>)}</ul>
            )}
          </div>
        </section>
      )}
      {rev.data && (
        <section className="mt-8">
          <h2 className="heading mb-3 text-lg">Revenue by day</h2>
          <Table head={['Day', 'Type', 'Payments', 'Gross', 'Refunded']} empty={!rev.data.length}>
            {rev.data.map((r) => (
              <tr key={`${r.day}-${r.purpose}`}><Td>{new Date(r.day).toLocaleDateString('en-IN')}</Td><Td>{r.purpose}</Td><Td>{r.count}</Td><Td className="tabular-nums">{money(r.grossMinor, 'INR')}</Td><Td className="tabular-nums text-muted">{money(r.refundedMinor, 'INR')}</Td></tr>
            ))}
          </Table>
        </section>
      )}
    </>
  );
}
