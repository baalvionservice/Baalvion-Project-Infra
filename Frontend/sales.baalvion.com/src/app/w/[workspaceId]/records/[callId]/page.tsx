'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { CALL_STATUS_LABEL, formatDuration, formatWhen } from '@/lib/text';
import type { CallDetail } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export default function CallPage() {
  const { workspace, base, path, canManage } = useWorkspace();
  const { callId } = useParams<{ callId: string }>();
  const load = useCallback(() => api<CallDetail>(`${base}/calls/${callId}`), [base, callId]);
  const { data, error } = useLoad(load);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;

  const agent = `${data.agentName} · version ${data.agentVersion}`;

  return (
    <>
      <PageHeader
        title={data.leadName ?? data.phone ?? 'Call'}
        note={`${data.direction === 'inbound' ? 'Incoming' : 'Outgoing'} call · ${formatWhen(data.startedAt, workspace.timezone)}`}
        actions={<Link href={`${path}/records`} className="link">All call records</Link>}
      />
      <div className="space-y-6">
        <Panel title="Result">
          <dl className="grid gap-x-4 gap-y-2 p-4 sm:grid-cols-[10rem_1fr]">
            <dt className="text-muted">Status</dt><dd>{CALL_STATUS_LABEL[data.status]}</dd>
            <dt className="text-muted">Length</dt><dd className="font-mono">{formatDuration(data.durationSeconds)}</dd>
            <dt className="text-muted">Number</dt><dd className="font-mono">{data.phone ?? '—'}</dd>
            <dt className="text-muted">Dialled by</dt>
            <dd>
              {data.source === 'manual' ? 'A person, from the call desk' : canManage ? <Link href={`${path}/agents/${data.agentId}`} className="link">{agent}</Link> : agent}
            </dd>
            {data.note && <><dt className="text-muted">Note</dt><dd className="whitespace-pre-wrap break-words">{data.note}</dd></>}
            {data.failureReason && <><dt className="text-muted">Why it failed</dt><dd className="break-words">{data.failureReason}</dd></>}
          </dl>
        </Panel>
        <Panel title="Summary">
          <p className="whitespace-pre-wrap break-words p-4">{data.summary ?? 'No summary.'}</p>
        </Panel>
        <Panel title="Transcript">
          {data.transcript?.length ? (
            <ol>
              {data.transcript.map((line, i) => (
                <li key={i} className="grid gap-x-4 border-b border-line px-4 py-2.5 last:border-b-0 sm:grid-cols-[6rem_1fr]">
                  <span className="font-medium capitalize text-ink">{line.speaker}</span>
                  <span className="break-words">{line.text}</span>
                </li>
              ))}
            </ol>
          ) : <p className="p-4 text-muted">No transcript. Calls dialled by hand are not transcribed.</p>}
        </Panel>
      </div>
    </>
  );
}
