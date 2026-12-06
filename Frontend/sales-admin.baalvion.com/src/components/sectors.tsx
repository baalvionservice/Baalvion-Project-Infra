'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { count } from '@/lib/text';
import type { Activity, BusinessActivity, Sector } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

export const UNSET = 'unset';

export const sectorOf = (b: BusinessActivity) => b.industry ?? UNSET;

export const sectorLabel = (sectors: Sector[], id: string) => sectors.find((s) => s.id === id)?.label ?? 'Sector not set';

/** The sectors that have at least one business, in the order the team sells into them. */
export function sectorGroups({ businesses, sectors }: Activity) {
  return [...sectors.map((s) => s.id), UNSET]
    .map((id) => ({ id, label: sectorLabel(sectors, id), members: businesses.filter((b) => sectorOf(b) === id) }))
    .filter((g) => g.members.length > 0);
}

export function SectorTable({ activity, paying }: { activity: Activity; paying: Set<string> }) {
  const groups = sectorGroups(activity);
  return (
    <Panel title="Your business by sector" note="Calls and bookings are for the last 7 days">
      {groups.length === 0 ? <p className="p-5 text-muted">No business has joined yet.</p> : (
        <div className="overflow-x-auto">
          <table className="sheet [&_td]:px-2.5 [&_th]:px-2.5 sm:[&_td]:px-5 sm:[&_th]:px-5">
            <thead><tr><th>Sector</th><th className="text-right">Total</th><th className="text-right">Paying</th><th className="text-right">Calls</th><th className="text-right">Booked</th></tr></thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <td><Link href={`/businesses/health?sector=${g.id}`} className="name underline-offset-4 hover:underline">{g.label}</Link></td>
                  <td className="text-right">{g.members.length}</td>
                  <td className="text-right">{g.members.filter((b) => paying.has(b.id)).length}</td>
                  <td className="text-right">{g.members.reduce((n, b) => n + b.week.incoming + b.week.outgoing, 0)}</td>
                  <td className="text-right">{g.members.reduce((n, b) => n + b.week.booked, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export function SectorOptions({ sectors }: { sectors: Sector[] }) {
  return <>{sectors.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</>;
}

export function SectorChoice({ business, onDone }: { business: BusinessActivity; onDone: () => Promise<void> }) {
  const sectors = useLoad(useCallback(() => api<Sector[]>('/platform/sectors'), []));
  const { busy, error, run } = useAction();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const industry = new FormData(event.currentTarget).get('industry');
    void run(async () => {
      await api(`/platform/activity/${business.id}/sector`, { method: 'POST', body: { industry } });
      await onDone();
    });
  }

  if (!sectors.data) return sectors.error ? <Notice tone="error">{sectors.error}</Notice> : null;

  return (
    <Panel title={business.industry ? `Sector: ${sectorLabel(sectors.data, business.industry)}` : 'Sector not set'}>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3 p-5">
        <div className="min-w-[14rem]">
          <Field label="Kind of business">
            <select key={business.industry} name="industry" required defaultValue={business.industry ?? ''} className="control">
              <option value="" disabled>Choose one</option>
              <SectorOptions sectors={sectors.data} />
            </select>
          </Field>
        </div>
        <Button type="submit" busy={busy}>Save sector</Button>
        {error && <div className="w-full"><Notice tone="error">{error}</Notice></div>}
      </form>
    </Panel>
  );
}
