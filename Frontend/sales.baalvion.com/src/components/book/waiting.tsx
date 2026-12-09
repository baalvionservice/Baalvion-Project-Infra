'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { Appointment, Reschedules, WaitingPerson } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { Entry } from './entry';
import { dayAndTime } from './time';

const REFRESH_MS = 10_000;
const open = (p: WaitingPerson) => p.request?.status === 'waiting' || p.request?.status === 'calling';

function Progress({ person, onChanged }: { person: WaitingPerson; onChanged: () => Promise<void> }) {
  const { workspace, base, path, canManage } = useWorkspace();
  const { busy, error, run } = useAction();
  const { request } = person;

  const post = (url: string, body?: unknown) => run(async () => {
    await api(`${base}/${url}`, { method: 'POST', body });
    await onChanged();
  });

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
      {request && (
        <span className={request.status === 'gave_up' ? 'text-warn' : 'text-body'}>
          {request.note || 'The assistant will ring.'}
          {request.status === 'waiting' && new Date(request.notBefore) > new Date() && ` Next try ${dayAndTime(request.notBefore, workspace.timezone)}.`}
          {request.callId && <> <Link href={`${path}/records/${request.callId}`} className="underline underline-offset-2">The call</Link></>}
        </span>
      )}
      {!open(person) && person.cannot && <span className="text-warn">The assistant cannot ring them: {person.cannot}</span>}
      {canManage && person.mayCall === null && !open(person) && (
        <Button busy={busy} className="min-h-9 px-3" onClick={() => void post(`appointments/${person.id}/may-call`, { mayCall: true })}>
          They have agreed to be called
        </Button>
      )}
      {canManage && request?.status === 'waiting' && (
        <Button busy={busy} className="min-h-9 px-3" onClick={() => void post(`reschedules/${request.id}/stop`)}>Do not ring</Button>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

function RingAll({ data, onChanged }: { data: Reschedules; onChanged: () => Promise<void> }) {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();
  const [agentId, setAgentId] = useState('');
  const [skipped, setSkipped] = useState<{ appointmentId: string; name: string; reason: string }[]>([]);
  const toRing = data.people.filter((p) => !open(p) && !p.cannot);

  if (!data.ready) return <p className="text-muted">Calling by the assistant is not switched on for this account, so ring these people yourself.</p>;
  if (!data.agents.length) {
    return <p className="text-warn">No assistant may make these calls yet. Publish a service assistant that makes calls, and have service calls approved under Compliance.</p>;
  }
  const chosen = agentId || data.agents[0]!.id;

  const ring = () => run(async () => {
    const result = await api<{ skipped: typeof skipped }>(`${base}/reschedules`, {
      method: 'POST', body: { agentId: chosen, appointmentIds: toRing.map((p) => p.id) },
    });
    setSkipped(result.skipped);
    await onChanged();
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-72 max-w-full">
          <Field label="Assistant">
            <select value={chosen} onChange={(e) => setAgentId(e.target.value)} className="control">
              {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
        </div>
        <Button tone="primary" busy={busy} disabled={!toRing.length} onClick={() => void ring()}>
          {toRing.length ? `Ask the assistant to ring ${toRing.length === 1 ? '1 person' : `${toRing.length} people`}` : 'Nobody left to ask for'}
        </Button>
      </div>
      {data.testNumbersOnly && <p className="text-[12.5px] text-muted">Testing stage: only listed test numbers are rung.</p>}
      {skipped.length > 0 && <Notice tone="warn">Not queued: {skipped.map((s) => `${s.name} (${s.reason})`).join(' ')}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

export function Waiting({ appointments, day, onChanged }: { appointments: Appointment[]; day: string; onChanged: () => Promise<void> }) {
  const { base, canManage } = useWorkspace();
  const ids = appointments.map((a) => a.id).join();
  // `ids` is a dependency so that a newly closed day is asked about at once.
  const { data, error, reload } = useLoad(useCallback(() => api<Reschedules>(`${base}/reschedules?for=${ids.length}`), [base, ids]));
  const busy = data?.people.some(open) ?? false;

  useEffect(() => {
    if (!busy) return undefined;
    const timer = setInterval(() => { void reload(); void onChanged(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [busy, reload, onChanged]);

  const both = async () => { await onChanged(); await reload(); };

  return (
    <Panel title="Needs a new time" note="Booked on a day that has since been closed. Move them yourself, or have the assistant ring.">
      {canManage && data && <div className="border-b border-line bg-ground px-5 py-4"><RingAll data={data} onChanged={both} /></div>}
      {error && <div className="p-5"><Notice tone="error">{error}</Notice></div>}
      <ul className="divide-y divide-line">
        {appointments.map((a) => {
          const person = data?.people.find((p) => p.id === a.id);
          return (
            <Entry key={a.id} appointment={a} day={day} showDay onChanged={both}>
              {person && <Progress person={person} onChanged={both} />}
            </Entry>
          );
        })}
      </ul>
    </Panel>
  );
}
