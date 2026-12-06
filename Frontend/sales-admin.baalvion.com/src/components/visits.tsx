'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Empty, Figures, Notice, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { CUSTOMER_STATUS_LABEL, formatDate } from '@/lib/text';
import type { Customer, CustomerStatus, SalesOptions } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

const STATUSES = Object.keys(CUSTOMER_STATUS_LABEL) as CustomerStatus[];

export function Visits({ site }: { site: string }) {
  const [status, setStatus] = useState('');
  const load = useCallback(async () => {
    const [customers, options] = await Promise.all([api<Customer[]>('/sales/customers'), api<SalesOptions>('/sales/options')]);
    return { customers, options };
  }, []);
  const { data, error } = useLoad(load);

  const label = (list: { id: string; label: string }[], id: string) => list.find((o) => o.id === id)?.label ?? id;

  return (
    <>
      <PageHeader
        title="Businesses visited"
        note="Everything your team has added. To add a visit or send a sign-up link, use the sales desk."
        actions={<a href={`${site}/sales`} className="link">Open the sales desk</a>}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          <Figures items={STATUSES.map((s) => ({ label: CUSTOMER_STATUS_LABEL[s], value: data.customers.filter((c) => c.status === s).length }))} />
          <label className="flex items-center gap-3">
            <span className="text-[13px] font-medium text-ink">Show</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="control w-52">
              <option value="">All of them</option>
              {STATUSES.map((s) => <option key={s} value={s}>{CUSTOMER_STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          <div className="panel">
            {data.customers.filter((c) => !status || c.status === status).length === 0 ? <Empty>Nothing here yet.</Empty> : (
              <div className="relative overflow-x-auto">
                <table className="sheet">
                  <thead><tr><th>Business</th><th>Person</th><th>Area</th><th>Salesperson</th><th>Where it stands</th></tr></thead>
                  <tbody>
                    {data.customers.filter((c) => !status || c.status === status).map((c) => (
                      <tr key={c.id}>
                        <td><span className="name">{c.businessName}</span><span className="block text-[12.5px] text-muted">{label(data.options.industries, c.industry)}</span></td>
                        <td>{c.contactName}<span className="block text-[12.5px] text-muted">{c.contactPhone}</span></td>
                        <td>{c.area}<span className="block text-[12.5px] text-muted">{label(data.options.countries, c.country)}</span></td>
                        <td>{c.salespersonName ?? 'You'}</td>
                        <td>{CUSTOMER_STATUS_LABEL[c.status]}<span className="block text-[12.5px] text-muted">Changed {formatDate(c.updatedAt)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
