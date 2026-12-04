'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { CALL_STATUS_LABEL, formatDate, formatMoney } from '@/lib/text';
import type { AccountUsage, Overview, VoicePlatform } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Figure({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="bg-surface px-4 py-3">
      <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">{label}</p>
      <p className="mt-1 font-display text-[22px] font-semibold text-ink">{value}</p>
      {note && <p className="text-[13px] text-muted">{note}</p>}
    </div>
  );
}

function standing(a: AccountUsage) {
  if (!a.subscriptionId) return <span className="text-warn">No plan</span>;
  if (a.endingSoon) return <span className="text-warn">Ends {formatDate(a.endsOn!)}</span>;
  return a.endsOn ? `Until ${formatDate(a.endsOn)}` : 'Permanent';
}

function Calling({ voice }: { voice: VoicePlatform }) {
  return (
    <Panel title="Agent calling">
      <div className="p-4">
        {voice.ready ? (
          <p>{voice.released ? 'On for customers.' : `Test period: only ${count(voice.testNumbers, 'approved test number')} can be rung.`}</p>
        ) : (
          <>
            <p>{voice.enabled ? 'Switched on, but these settings are missing on the server:' : 'Switched off.'}</p>
            {voice.enabled && <p className="mt-2 break-words font-mono text-[13px] text-muted">{voice.missing.join(', ')}</p>}
          </>
        )}
      </div>
    </Panel>
  );
}

export default function PlatformOverview() {
  const loadOverview = useCallback(() => api<Overview>('/platform/overview'), []);
  const loadVoice = useCallback(() => api<VoicePlatform>('/platform/voice'), []);
  const overview = useLoad(loadOverview);
  const voice = useLoad(loadVoice);
  const error = overview.error ?? voice.error;
  const data = overview.data;

  return (
    <>
      <PageHeader title="Overview" note="Your businesses, what they bought and how much their agents talked." />
      {error && <Notice tone="error">{error}</Notice>}
      {!error && (!data || !voice.data) && <Loading />}
      {data && voice.data && (
        <div className="space-y-6">
          <div className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            <Figure label="Businesses" value={data.accounts.length} note={`${data.accounts.filter((a) => a.subscriptionId).length} on a plan`} />
            <Figure
              label="Received, last 12 months"
              value={data.received.length ? data.received.map((r) => formatMoney(r.currency, r.amount)).join(' · ') : '0'}
              note="Payments you recorded"
            />
            <Figure label="Agent minutes, 30 days" value={data.calls.reduce((n, c) => n + c.minutes, 0)} note={count(data.calls.reduce((n, c) => n + c.calls, 0), 'call')} />
            <Figure label="Sales team" value={data.team.salespeople} note={`${data.team.businesses} visited · ${data.team.joined} joined`} />
          </div>

          <Panel title="Businesses">
            {data.accounts.length === 0 ? (
              <p className="p-4 text-muted">None yet.</p>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="sheet">
                  <thead><tr><th>Business</th><th>Plan</th><th>Standing</th><th>Minutes</th><th>Received</th></tr></thead>
                  <tbody>
                    {data.accounts.map((a) => (
                      <tr key={a.id}>
                        <td><Link href={`/platform/accounts/${a.id}`} className="link">{a.name}</Link></td>
                        <td>{a.planName ?? ''}</td>
                        <td className="whitespace-nowrap">{standing(a)}</td>
                        <td className="whitespace-nowrap font-mono">
                          {a.subscriptionId ? <span className={a.extraMinutes ? 'text-danger' : undefined}>{a.minutesUsed} / {a.minutesIncluded}</span> : ''}
                        </td>
                        <td className="whitespace-nowrap">{a.subscriptionId ? `${formatMoney(a.currency!, a.paid)} of ${formatMoney(a.currency!, a.price!)}` : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {data.calls.length > 0 && (
            <Panel title="Agent calls, last 30 days">
              <ul>
                {data.calls.map((c) => (
                  <li key={c.status} className="flex justify-between gap-4 border-b border-line px-4 py-2.5 last:border-b-0">
                    <span>{CALL_STATUS_LABEL[c.status]}</span><span className="font-mono">{c.calls}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Calling voice={voice.data} />
        </div>
      )}
    </>
  );
}
