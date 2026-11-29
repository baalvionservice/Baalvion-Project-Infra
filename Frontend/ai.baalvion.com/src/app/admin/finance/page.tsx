'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td, usd } from '@/components/admin/table';
import { money } from '@/lib/format';
import { ErrorState, LoadingState, Notice, PageHeader, Select, Stat } from '@/components/ui';

interface Wallets {
  outstanding: { source: string; credits: number; holders: number }[]; held: { credits: number; reservations: number };
  movement: { type: string; credits: number; entries: number }[]; largestBalances: { userId: string; credits: number }[];
  reconciliation: { balanced: boolean; mismatches: { userId: string; ledger: number; buckets: number }[] };
}
interface Customers { usdInrRate: number | null; customers: { userId: string; revenueInrMinor: number; jobs: number; credits: number; costUsdMicros: number; contributionInrMinor: number | null }[] }
interface Products {
  generation: { product: string; jobs: number; succeeded: number; teamJobs: number; credits: number; costUsdMicros: number }[];
  activity: { posts: number; workflowRuns: number; uploads: number; brands: number };
}

const PRODUCT: Record<string, string> = { studio: 'Studio', smart_select: 'Choose for me', developer_api: 'Developer API', workflows: 'Workflows', staff_tests: 'Staff tests' };
const n = (v: number) => v.toLocaleString('en-IN');
const user = (id: string) => <Link href={`/admin/users/${id}`} className="font-mono text-xs underline-offset-4 hover:underline">{id.slice(0, 8)}</Link>;

export default function AdminFinance() {
  const [days, setDays] = useState(30);
  const wallets = useAdmin<Wallets>(`/reports/wallets?days=${days}`);
  const customers = useAdmin<Customers>(`/reports/customers?days=${days}`);
  const products = useAdmin<Products>(`/reports/products?days=${days}`);
  const error = wallets.error ?? customers.error ?? products.error;

  return (
    <>
      <PageHeader eyebrow="Admin" title="Finance" description="Credits owed to customers, what each customer brings in and costs, and where the work comes from."
        actions={<Select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-36"><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={365}>1 year</option></Select>} />
      {error ? <ErrorState message={error} /> : !wallets.data || !customers.data || !products.data ? <LoadingState rows={6} /> : (
        <div className="space-y-8">
          {wallets.data.reconciliation.balanced
            ? <Notice tone="ok">Ledger and wallets agree for every account.</Notice>
            : <ErrorState title="Ledger and wallets disagree" message={wallets.data.reconciliation.mismatches.map((m) => `${m.userId}: ledger ${m.ledger}, wallet ${m.buckets}`).join('; ')} />}

          <section>
            <h2 className="heading mb-3 text-lg">Credits owed</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {wallets.data.outstanding.map((o) => <Stat key={o.source} label={o.source} value={n(o.credits)} hint={`${n(o.holders)} accounts`} />)}
              <Stat label="Held by running jobs" value={n(wallets.data.held.credits)} hint={`${wallets.data.held.reservations} reservations`} />
            </div>
            <div className="mt-3"><Table head={['Ledger movement', 'Credits', 'Entries']} empty={!wallets.data.movement.length}>
              {wallets.data.movement.map((m) => <tr key={m.type}><Td className="capitalize">{m.type}</Td><Td className="tabular-nums">{n(m.credits)}</Td><Td className="tabular-nums">{n(m.entries)}</Td></tr>)}
            </Table></div>
          </section>

          <section>
            <h2 className="heading mb-3 text-lg">By customer</h2>
            {customers.data.usdInrRate === null && <div className="mb-3"><Notice>No exchange rate is set, so margin is not calculated. Finance can enter one under Settings.</Notice></div>}
            <Table head={['Customer', 'Revenue', 'Generations', 'Credits used', 'Provider cost', 'Margin']} empty={!customers.data.customers.length}>
              {customers.data.customers.map((c) => (
                <tr key={c.userId}>
                  <Td>{user(c.userId)}</Td><Td className="tabular-nums">{money(c.revenueInrMinor)}</Td><Td className="tabular-nums">{n(c.jobs)}</Td>
                  <Td className="tabular-nums">{n(c.credits)}</Td><Td className="tabular-nums">{usd(c.costUsdMicros)}</Td>
                  <Td className="tabular-nums">{c.contributionInrMinor === null ? '—' : money(c.contributionInrMinor)}</Td>
                </tr>
              ))}
            </Table>
            <p className="mt-2 text-xs text-muted">A team’s generations are counted against whoever’s credits paid. Cost is what the provider billed where it reports it, otherwise the listed price.</p>
          </section>

          <section>
            <h2 className="heading mb-3 text-lg">By product</h2>
            <Table head={['Product', 'Generations', 'Succeeded', 'In teams', 'Credits', 'Provider cost']} empty={!products.data.generation.length}>
              {products.data.generation.map((p) => <tr key={p.product}><Td>{PRODUCT[p.product] ?? p.product}</Td><Td>{n(p.jobs)}</Td><Td>{n(p.succeeded)}</Td><Td>{n(p.teamJobs)}</Td><Td>{n(p.credits)}</Td><Td>{usd(p.costUsdMicros)}</Td></tr>)}
            </Table>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <Stat label="Posts drafted" value={n(products.data.activity.posts)} /><Stat label="Workflow runs" value={n(products.data.activity.workflowRuns)} />
              <Stat label="Files added" value={n(products.data.activity.uploads)} /><Stat label="Brands" value={n(products.data.activity.brands)} />
            </div>
          </section>

          <section>
            <h2 className="heading mb-3 text-lg">Largest balances</h2>
            <Table head={['Customer', 'Credits']} empty={!wallets.data.largestBalances.length}>
              {wallets.data.largestBalances.map((b) => <tr key={b.userId}><Td>{user(b.userId)}</Td><Td className="tabular-nums">{n(b.credits)}</Td></tr>)}
            </Table>
          </section>
        </div>
      )}
    </>
  );
}
