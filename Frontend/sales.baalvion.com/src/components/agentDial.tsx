'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { CallDetail, VoiceStatus } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

/** Shown only once agent calling is switched on for the platform. */
export function AgentDial({ onDialled }: { onDialled: () => Promise<void> }) {
  const { base, path, canManage } = useWorkspace();
  const load = useCallback(() => api<VoiceStatus>(`${base}/voice`), [base]);
  const { data } = useLoad(load);
  const { busy, error, run } = useAction();
  const [agentId, setAgentId] = useState('');
  const [result, setResult] = useState<CallDetail | 'none' | null>(null);

  if (!data?.ready) return null;
  const chosen = agentId || data.agents[0]?.id || '';

  const dial = () =>
    run(async () => {
      setResult(null);
      try {
        const call = await api<CallDetail | null>(`${base}/calls/dial`, { method: 'POST', body: { agentId: chosen } });
        setResult(call ?? 'none');
      } finally {
        await onDialled();
      }
    });

  return (
    <Panel title="Agent calls">
      {data.agents.length === 0 ? (
        <p className="p-4 text-muted">
          No agent may call yet. Publish one that makes calls, of a kind that compliance has approved.
          {canManage && <> <Link href={`${path}/agents`} className="link">Open agents</Link></>}
        </p>
      ) : (
        <div className="flex flex-wrap items-end gap-3 p-4">
          <div className="w-64">
            <Field label="Agent">
              <select value={chosen} onChange={(e) => setAgentId(e.target.value)} className="control">
                {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name} · v{a.version}</option>)}
              </select>
            </Field>
          </div>
          <Button tone="primary" busy={busy} onClick={() => void dial()}>Agent calls the next lead</Button>
        </div>
      )}
      {data.testNumbersOnly && <p className="px-4 pb-3 text-[13px] text-warn">Test period: only approved test numbers are rung.</p>}
      {error && <div className="px-4 pb-4"><Notice tone="error">{error}</Notice></div>}
      {result === 'none' && <div className="px-4 pb-4"><Notice>No lead is due for a call right now.</Notice></div>}
      {result && result !== 'none' && (
        <div className="px-4 pb-4">
          <Notice>Calling {result.leadName ?? result.phone}. <Link href={`${path}/records/${result.id}`} className="link">Follow the call</Link></Notice>
        </div>
      )}
    </Panel>
  );
}
