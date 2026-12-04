'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { AgentDial } from '@/components/agentDial';
import { Loading } from '@/components/gate';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { CHANNEL_LABEL, CHANNELS, COMPLIANCE_LABEL, formatWhen } from '@/lib/text';
import type { Channel, Compliance, Task } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const OUTCOMES = [
  { value: 'reached', label: 'Reached them' },
  { value: 'no_answer', label: 'No answer' },
  { value: 'busy', label: 'Busy' },
  { value: 'failed', label: 'Did not connect' },
] as const;

const STOPS = [
  { value: 'invalid_contact', label: 'Wrong number or address' },
  { value: 'opted_out', label: 'Asked us to stop' },
] as const;

function Outcome({ task, onDone }: { task: Task; onDone: () => Promise<void> }) {
  const { base, path, workspace } = useWorkspace();
  const { busy, error, run } = useAction();
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState<(typeof STOPS)[number] | null>(null);
  const name = task.leadName ?? task.phone ?? task.email ?? 'Unnamed lead';

  const record = (outcome: string) =>
    run(async () => {
      try {
        await api(`${base}/outreach/attempts/${task.attemptId}/result`, {
          method: 'POST',
          body: { outcome, ...(note.trim() ? { note: note.trim() } : {}) },
        });
      } finally {
        await onDone();
      }
    });

  return (
    <li className="border-b border-line p-4 last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p>
          <Link href={`${path}/leads/${task.leadId}`} className="link text-[17px]">{name}</Link>
          <span className="ml-3 text-muted">{CHANNEL_LABEL[task.channel]} · attempt {task.attempts}</span>
        </p>
        {task.leaseExpiresAt && <p className="text-[13px] text-muted">Record by {formatWhen(task.leaseExpiresAt, workspace.timezone)}</p>}
      </div>
      <p className="mt-2 font-mono text-[26px] text-ink">
        {task.channel === 'email' ? <span className="break-all">{task.email}</span> : <a href={`tel:${task.phone}`}>{task.phone}</a>}
      </p>
      <div className="mt-3 max-w-xl">
        <Field label="Note (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} className="control" /></Field>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {OUTCOMES.map((o) => (
          <Button key={o.value} tone={o.value === 'reached' ? 'primary' : 'plain'} busy={busy} onClick={() => void record(o.value)}>{o.label}</Button>
        ))}
        {STOPS.map((o) => <Button key={o.value} tone="danger" busy={busy} onClick={() => setConfirming(o)}>{o.label}</Button>)}
      </div>
      {confirming && (
        <div className="mt-3">
          <Notice tone="warn">
            “{confirming.label}” blocks further contact with {name}.
            <span className="mt-3 flex gap-2">
              <Button tone="danger" busy={busy} onClick={() => void record(confirming.value)}>Confirm</Button>
              <Button onClick={() => setConfirming(null)}>Cancel</Button>
            </span>
          </Notice>
        </div>
      )}
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

export default function CallDesk() {
  const { workspace, base, path } = useWorkspace();
  const load = useCallback(() => api<Task[]>(`${base}/outreach/tasks`), [base]);
  const { data, error, reload } = useLoad(load);
  const loadRules = useCallback(() => api<Compliance>(`${base}/compliance`), [base]);
  const rules = useLoad(loadRules).data;
  const { busy, error: claimError, run } = useAction();
  const [channel, setChannel] = useState<Channel>('voice');
  const [nothingDue, setNothingDue] = useState(false);
  const callsBlocked = !workspace.isDemo && channel === 'voice' && rules !== null && !rules.callingAllowed;

  const take = () =>
    run(async () => {
      const claimed = await api<unknown>(`${base}/outreach/claim`, { method: 'POST', body: { channel } });
      setNothingDue(!claimed);
      await reload();
    });

  const active = data?.filter((t) => t.status === 'claimed') ?? [];
  const waiting = data?.filter((t) => t.status === 'waiting') ?? [];

  return (
    <>
      <PageHeader
        title="Call desk"
        note="The next lead is handed out only if every contact rule passes at that moment."
        actions={
          <div className="flex gap-2">
            <select aria-label="Channel" className="control w-40" value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
              {CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
            </select>
            <Button tone="primary" busy={busy} disabled={workspace.isDemo || callsBlocked || (channel === 'voice' && !rules)} onClick={() => void take()}>Take next lead</Button>
          </div>
        }
      />
      <div className="space-y-6">
        {workspace.isDemo && <Notice>Taking leads is switched off in the demo account.</Notice>}
        {callsBlocked && (
          <Notice tone="warn">
            Phone calls are switched off until compliance is approved ({COMPLIANCE_LABEL[rules.status].toLowerCase()}{rules.expired ? ', expired' : ''}).{' '}
            {workspace.role === 'sales' ? 'Ask your account owner.' : <Link href={`${path}/compliance`} className="underline underline-offset-4">Open compliance</Link>}
          </Notice>
        )}
        {rules?.approval && channel === 'voice' && (
          <p className="text-[13px] text-muted">Approved for {rules.approval.useCases.join(' and ')} calls. Permitted caller numbers: {rules.approval.numbers}.</p>
        )}
        {channel === 'voice' && !workspace.isDemo && <AgentDial onDialled={reload} />}
        {claimError && <Notice tone="error">{claimError}</Notice>}
        {nothingDue && <Notice>Nothing is due on this channel right now.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        {!data && !error && <Loading />}
        {active.length > 0 && (
          <Panel title="In progress">
            <ul>{active.map((task) => <Outcome key={`${task.id}-${task.attempts}`} task={task} onDone={reload} />)}</ul>
          </Panel>
        )}
        {data && (
          <Panel title={`Waiting (${waiting.length})`}>
            {waiting.length === 0 ? (
              <p className="p-4 text-muted">The queue is empty. Add leads from <Link href={`${path}/leads?stage=eligible`} className="link">those ready to contact</Link>.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="sheet">
                  <thead><tr><th>Lead</th><th>Channel</th><th>Due</th><th>Attempts</th></tr></thead>
                  <tbody>
                    {waiting.map((t) => (
                      <tr key={t.id}>
                        <td><Link href={`${path}/leads/${t.leadId}`} className="link">{t.leadName ?? t.phone ?? t.email}</Link></td>
                        <td>{CHANNEL_LABEL[t.channel]}</td>
                        <td>{formatWhen(t.notBefore, workspace.timezone)}</td>
                        <td className="font-mono">{t.attempts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
