'use client';

import { useState } from 'react';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td, usd } from '@/components/admin/table';
import { money } from '@/lib/format';
import { BarChart, ErrorState, LoadingState, Notice, PageHeader, Select, Stat } from '@/components/ui';

interface Row { key: string; requests: number; succeeded: number; failed: number; credits: number; costUsdMicros: number; billedUsdMicros: number; billedJobs: number }
interface Report {
  totals: { requests: number; succeeded: number; failed: number; creditsCharged: number; costUsdMicros: number; billedUsdMicros: number; billedJobs: number };
  revenueInrMinor: number; usdInrRate: number | null; providerCostInrMinor: number | null; contributionInrMinor: number | null;
  byProvider: Row[]; byModel: Row[]; byChannel: Row[];
  trend: { day: string; jobs: number; failed: number; costUsdMicros: number; revenueMinor: number }[];
}

function Breakdown({ title, label, rows }: { title: string; label: string; rows: Row[] }) {
  return (
    <section className="mt-8">
      <h2 className="heading mb-3 text-lg">{title}</h2>
      <Table head={[label, 'Requests', 'Succeeded', 'Failed', 'Credits', 'Provider cost', 'Of which billed']} empty={!rows.length}>
        {rows.map((r) => (
          <tr key={r.key}>
            <Td className="font-medium">{r.key}</Td><Td className="tabular-nums">{r.requests}</Td><Td className="tabular-nums">{r.succeeded}</Td><Td className="tabular-nums">{r.failed}</Td>
            <Td className="tabular-nums">{Number(r.credits).toLocaleString('en-IN')}</Td><Td className="tabular-nums">{usd(r.costUsdMicros)}</Td>
            <Td className="tabular-nums text-muted">{r.billedJobs ? `${usd(r.billedUsdMicros)} (${r.billedJobs})` : 'not reported'}</Td>
          </tr>
        ))}
      </Table>
    </section>
  );
}

export default function AdminUsage() {
  const [days, setDays] = useState(30);
  const { data, error } = useAdmin<Report>(`/usage-report?days=${days}`);
  if (error) return <ErrorState message={error} />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Usage and cost" actions={<Select value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-40" aria-label="Period"><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last year</option></Select>} />
      {!data ? <LoadingState rows={4} /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Requests" value={data.totals.requests.toLocaleString('en-IN')} hint={`${data.totals.succeeded} succeeded · ${data.totals.failed} failed`} />
            <Stat label="Customer revenue" value={money(Number(data.revenueInrMinor), 'INR')} hint="Payments received, less refunds" />
            <Stat label="Provider expense" value={usd(data.totals.costUsdMicros)} hint={data.totals.billedJobs ? `${usd(data.totals.billedUsdMicros)} confirmed by providers` : 'Computed from registry prices'} />
            <Stat label="Gross contribution" value={data.contributionInrMinor === null ? '—' : money(Number(data.contributionInrMinor), 'INR')} hint={data.usdInrRate ? `Revenue less expense at ₹${data.usdInrRate} per USD` : 'Set a rupee rate in Settings'} />
          </div>
          <div className="mt-4"><Notice>Revenue is money received in the period, not credits consumed, and credits can be bought in one period and spent in another. Staff test runs are included in expense.</Notice></div>
          <section className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="card p-5"><BarChart label="Requests per day" data={data.trend.map((t) => ({ day: t.day, value: t.jobs }))} /></div>
            <div className="card p-5"><BarChart label="Provider expense per day" tone="iris" data={data.trend.map((t) => ({ day: t.day, value: Number(t.costUsdMicros) }))} format={(n) => usd(n)} /></div>
          </section>
          <Breakdown title="By provider" label="Provider" rows={data.byProvider} />
          <Breakdown title="By model" label="Model" rows={data.byModel} />
          <Breakdown title="By channel" label="Channel" rows={data.byChannel} />
        </>
      )}
    </>
  );
}
