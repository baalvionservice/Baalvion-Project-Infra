'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import { useIdentity } from '@/lib/auth/identity';
import type { Credits } from '@/lib/types';
import { date } from '@/lib/format';
import { Button, ButtonLink, ErrorState, Input, LoadingState, PageHeader, Stat, cn, useToast } from '@/components/ui';

interface Entry { id: number; type: 'grant' | 'reserve' | 'release' | 'expire' | 'revoke'; amount: number; balanceAfter: number; source: string | null; reason: string; createdAt: string }
const LABEL: Record<Entry['type'], string> = { grant: 'Added', reserve: 'Reserved', release: 'Returned', expire: 'Expired', revoke: 'Removed' };
const SOURCES: Record<string, string> = { subscription: 'Plan', purchase: 'Purchased', promotional: 'Promotional', refund: 'Refund', adjustment: 'Adjustment' };

export default function CreditsPage() {
  const toast = useToast();
  const { refresh } = useIdentity();
  const [summary, setSummary] = useState<Credits | null>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);

  const load = useCallback(async () => {
    const [s, h] = await Promise.all([api.get<Credits>('/credits'), api.get<{ items: Entry[]; nextCursor: string | null }>('/credits/history')]);
    if (!s.ok) return setError(s.error.message);
    setSummary(s.data);
    if (h.ok) { setEntries(h.data.items); setCursor(h.data.nextCursor); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const more = async () => {
    const h = await api.get<{ items: Entry[]; nextCursor: string | null }>(`/credits/history?before=${cursor}`);
    if (h.ok) { setEntries((e) => [...(e ?? []), ...h.data.items]); setCursor(h.data.nextCursor); }
  };

  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    setRedeeming(true);
    const r = await api.post<{ credits: number; expiresInDays: number }>('/credits/redeem', { code });
    setRedeeming(false);
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', `${r.data.credits} credits added, valid for ${r.data.expiresInDays} days.`);
    setCode('');
    void load();
    void refresh();
  }

  return (
    <>
      <PageHeader eyebrow="Credits" title="Credit balance" actions={<ButtonLink href="/dashboard/billing">Buy credits</ButtonLink>} />
      {error ? <ErrorState message={error} /> : !summary ? <LoadingState rows={3} /> : (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Available" value={summary.available.toLocaleString('en-IN')} hint={summary.nextExpiry ? `Next expiry ${date(summary.nextExpiry)}` : 'Nothing expiring'} />
            <Stat label="Held by running jobs" value={summary.held.toLocaleString('en-IN')} hint="Returned or charged when they finish" />
            <div className="card p-5">
              <p className="eyebrow">By source</p>
              <ul className="mt-2 space-y-1 text-sm">
                {Object.entries(summary.bySource).length === 0 ? <li className="text-muted">No credits yet</li> : Object.entries(summary.bySource).map(([k, v]) => <li key={k} className="flex justify-between"><span className="text-muted">{SOURCES[k] ?? k}</span><span className="tabular-nums">{v!.toLocaleString('en-IN')}</span></li>)}
              </ul>
            </div>
          </div>

          <form onSubmit={redeem} className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
            <div className="flex-1"><p className="font-medium">Have a promo code?</p><p className="text-sm text-muted">Promotional credits are added straight to your balance.</p></div>
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CODE" className="sm:w-48" aria-label="Promo code" maxLength={40} />
            <Button type="submit" variant="secondary" loading={redeeming} disabled={code.length < 3}>Redeem</Button>
          </form>

          <section>
            <h2 className="heading mb-3 text-lg">Ledger</h2>
            {!entries || entries.length === 0 ? <p className="text-sm text-muted">No credit activity yet.</p> : (
              <div className="overflow-x-auto rounded-card border border-line">
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface text-xs text-muted"><tr><th className="px-4 py-3 font-medium">When</th><th className="px-4 py-3 font-medium">What</th><th className="px-4 py-3 text-right font-medium">Change</th><th className="px-4 py-3 text-right font-medium">Balance</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {entries.map((e) => (
                      <tr key={e.id}>
                        <td className="whitespace-nowrap px-4 py-3 text-muted">{date(e.createdAt)}</td>
                        <td className="px-4 py-3"><span className="text-muted">{LABEL[e.type]} · </span>{e.reason}</td>
                        <td className={cn('px-4 py-3 text-right tabular-nums', e.amount > 0 ? 'text-ok' : 'text-foreground')}>{e.amount > 0 ? '+' : ''}{e.amount.toLocaleString('en-IN')}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-muted">{e.balanceAfter.toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {cursor && <div className="mt-4 text-center"><Button variant="secondary" size="sm" onClick={more}>Older entries</Button></div>}
          </section>
        </div>
      )}
    </>
  );
}
