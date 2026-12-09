'use client';

import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { useMe } from '@/components/me';
import { Button, Empty, Figures, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { date, number } from '@/lib/text';
import type { Customers } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const money = (minor: string, currency: string) => new Intl.NumberFormat('en', { style: 'currency', currency }).format(Number(minor) / 100);
const STATE = { created: 'Not confirmed', paid: 'Paid', failed: 'Not completed', refunding: 'Refund: check panel', refunded: 'Refunded' } as const;

export default function CustomersPage() {
  const { isAdmin, isCompany } = useMe();
  const { data, error, reload } = useLoad(useCallback(() => api<Customers>('/customers'), []));
  const action = useAction();

  if (!isAdmin || !isCompany) return <Notice tone="warn">This page is for the company’s admins.</Notice>;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  const paying = data.workspaces.filter((w) => w.plan !== 'free').length;

  return (
    <>
      <PageHeader title="Customers" note="Who uses the service and what they paid. Their websites and findings stay private to them." />
      <div className="space-y-6">
        {action.error && <Notice tone="error">{action.error}</Notice>}
        <Figures items={[
          { label: 'Workspaces', value: number(data.workspaces.length) },
          { label: 'On a paid plan', value: number(paying) },
          { label: 'Taken, last 30 days', value: data.last30Days.length ? data.last30Days.map((t) => money(t.minor, t.currency)).join(' + ') : '—', note: 'Confirmed payments, before fees and tax' },
          { label: 'Payments, last 30 days', value: number(data.last30Days.reduce((n, t) => n + t.payments, 0)) },
        ]} />
        <Panel title="Workspaces">
          {data.workspaces.length === 0 ? <Empty>No customers yet.</Empty> : (
            <div className="overflow-x-auto"><table className="sheet">
              <thead><tr><th>Business</th><th>Owner</th><th>Plan</th><th>Until</th><th>Websites</th><th>People</th><th>Last audit</th><th>Joined</th></tr></thead>
              <tbody>{data.workspaces.map((w) => (
                <tr key={w.id}><td className="name">{w.name}</td><td className="break-all">{w.owner ?? '—'}</td><td>{w.plan}</td><td>{date(w.until)}</td><td>{w.sites}</td><td>{w.people}</td><td>{date(w.lastAudit)}</td><td>{date(w.createdAt)}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </Panel>
        <Panel title="Payments">
          {data.orders.length === 0 ? <Empty>No payments yet.</Empty> : (
            <div className="overflow-x-auto"><table className="sheet">
              <thead><tr><th>Date</th><th>Business</th><th>Plan</th><th>Amount</th><th>State</th><th></th></tr></thead>
              <tbody>{data.orders.map((o) => (
                <tr key={o.id}>
                  <td>{date(o.createdAt)}</td><td>{o.customer}</td><td>{o.plan} · 1 {o.period}</td><td>{money(o.chargeMinor, o.currency)} via {o.provider}</td>
                  <td>{STATE[o.status]}{o.note && <span className="block text-[12.5px] text-muted">{o.note}</span>}</td>
                  <td>{o.refundable && (
                    <><Button tone="danger" busy={action.busy} onClick={() => {
                      if (window.confirm(`Return ${money(o.chargeMinor, o.currency)} to ${o.customer} and take the paid time away?${o.withinRule ? '' : ' This is outside the published refund rule.'}`)) {
                        void action.run(async () => { await api(`/customers/payments/${o.id}/refund`, { method: 'POST' }); await reload(); });
                      }
                    }}>Refund</Button>{o.withinRule && <span className="mt-1 block text-[12.5px] text-muted">Within the 7-day rule</span>}</>
                  )}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </Panel>
      </div>
    </>
  );
}
