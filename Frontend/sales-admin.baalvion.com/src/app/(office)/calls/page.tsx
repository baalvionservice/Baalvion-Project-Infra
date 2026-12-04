'use client';

import { useCallback } from 'react';
import { MinutesChart } from '@/components/chart';
import { Loading } from '@/components/gate';
import { Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useDesk } from '@/lib/desk';
import { CALL_STATUS_LABEL, count } from '@/lib/text';
import type { VoicePlatform } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';

function State({ voice }: { voice: VoicePlatform }) {
  if (voice.ready && voice.released) return <p className="px-5 py-5"><strong className="name">On for customers.</strong></p>;
  if (voice.ready) return <p className="px-5 py-5"><strong className="name">Test period.</strong> Only {count(voice.testNumbers, 'approved test number')} can be rung.</p>;
  return (
    <div className="px-5 py-5">
      <p><strong className="name">{voice.enabled ? 'Switched on, but not ready.' : 'Switched off.'}</strong> No real call can be made.</p>
      {voice.enabled && (
        <>
          <p className="mt-3 text-muted">These settings are missing on the server:</p>
          <p className="mt-1 break-words font-mono text-[12.5px]">{voice.missing.join(', ')}</p>
        </>
      )}
    </div>
  );
}

export default function Calling() {
  const { overview, error } = useDesk();
  const voice = useLoad(useCallback(() => api<VoicePlatform>('/platform/voice'), []));
  const failed = error ?? voice.error;
  if (failed) return <Notice tone="error">{failed}</Notice>;
  if (!overview || !voice.data) return <Loading />;

  return (
    <>
      <PageHeader title="Agent calling" note="Whether agents can ring people, and what they did in the last 30 days." />
      <div className="space-y-8">
        <Panel title="Today"><State voice={voice.data} /></Panel>
        <Panel title="Minutes your agents talked" note="Each day for the last 30 days"><MinutesChart days={overview.daily} /></Panel>
        <Panel title="How the calls ended" note="Last 30 days">
          {overview.calls.length === 0 ? <Empty>No agent calls yet.</Empty> : (
            <table className="sheet">
              <thead><tr><th>Result</th><th>Calls</th><th>Minutes</th></tr></thead>
              <tbody>
                {overview.calls.map((c) => <tr key={c.status}><td>{CALL_STATUS_LABEL[c.status]}</td><td>{c.calls}</td><td>{c.minutes}</td></tr>)}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </>
  );
}
