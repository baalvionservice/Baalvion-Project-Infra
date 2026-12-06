'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback } from 'react';
import { Loading } from '@/components/gate';
import { BuyerPanels } from '@/components/property/buyer';
import { Button, Field, Notice, PageHeader, Panel, StageTag } from '@/components/ui';
import { api } from '@/lib/api';
import { kindOf } from '@/lib/sector';
import { BLOCKER_LABEL, CHANNEL_LABEL, CHANNELS, formatDay, formatWhen, leadName, MOVES, STAGE_LABEL, stageReason, WAITABLE } from '@/lib/text';
import type { Channel, LeadDetail, Verdict } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export default function LeadPage() {
  const { leadId } = useParams<{ leadId: string }>();
  const { workspace, base, path, canManage } = useWorkspace();
  const url = `${base}/leads/${leadId}`;

  const load = useCallback(async () => {
    const lead = await api<LeadDetail>(url);
    const verdicts = await Promise.all(CHANNELS.map((c) => api<Verdict>(`${url}/contactability?channel=${c}`)));
    return { lead, verdicts: Object.fromEntries(CHANNELS.map((c, i) => [c, verdicts[i]!])) as Record<Channel, Verdict> };
  }, [url]);
  const { data, error, reload } = useLoad(load);
  const action = useAction();

  const act = (call: () => Promise<unknown>) =>
    action.run(async () => {
      try {
        await call();
      } finally {
        // Also after a refusal: the page may be showing something out of date.
        await reload();
      }
    });
  const post = (suffix: string, body?: unknown, method = 'POST') => act(() => api(`${url}${suffix}`, { method, body }));

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  const { lead, verdicts } = data;
  const when = (iso: string | null) => formatWhen(iso, workspace.timezone);
  const moves = (MOVES[lead.stage] ?? []).filter(() => canManage || lead.stage !== 'lost');

  function recordConsent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const evidence = String(form.get('evidence') ?? '').trim();
    void post('/consents', {
      channel: form.get('channel'),
      action: form.get('answer'),
      source: String(form.get('source')),
      ...(evidence ? { evidence } : {}),
    }).then((ok) => ok && element.reset());
  }

  function stopContact(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason'));
    void act(async () => {
      for (const entry of [
        { kind: 'phone', value: lead.phone },
        { kind: 'email', value: lead.email },
      ]) {
        if (entry.value) await api(`${base}/suppressions`, { method: 'POST', body: { ...entry, reason } });
      }
    });
  }

  return (
    <>
      <p className="mb-3 text-[13px]"><Link href={`${path}/leads`} className="link">All leads</Link></p>
      <PageHeader
        title={leadName(lead)}
        note={
          <span className="flex flex-wrap gap-x-5 gap-y-1">
            {lead.phone && <a href={`tel:${lead.phone}`} className="font-mono">{lead.phone}</a>}
            {lead.email && <span className="break-all">{lead.email}</span>}
            {lead.projects.map((p) => <span key={p.id}>{p.name}</span>)}
          </span>
        }
        actions={<StageTag stage={lead.stage} />}
      />
      <div className="space-y-6">
        {action.error && <Notice tone="error">{action.error}</Notice>}
        {lead.duplicateReview === 'pending' && (
          <Notice tone="warn">
            This shares an email with <Link href={`${path}/leads/${lead.possibleDuplicateOf}`} className="underline underline-offset-4">another lead</Link> but has a different phone number.
            {canManage ? (
              <span className="mt-3 flex flex-wrap gap-2">
                <Button busy={action.busy} onClick={() => void post('/duplicate-review', { decision: 'distinct' })}>A different person</Button>
                <Button tone="danger" busy={action.busy} onClick={() => void post('/duplicate-review', { decision: 'duplicate' })}>Same person, do not contact</Button>
              </span>
            ) : ' A manager needs to decide.'}
          </Notice>
        )}
        {lead.openTask && (
          <Notice>
            {lead.openTask.status === 'claimed'
              ? <>Being contacted now. <Link href={`${path}/calls`} className="link">Record the outcome on the call desk</Link>.</>
              : <>Queued for {CHANNEL_LABEL[lead.openTask.channel].toLowerCase()}, due {when(lead.openTask.not_before)}. Attempts so far: {lead.openTask.attempts}.</>}
          </Notice>
        )}
        {moves.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {moves.map((move) => (
              <Button key={move.to} busy={action.busy} onClick={() => void post('/stage', { from: lead.stage, to: move.to })}>{move.label}</Button>
            ))}
          </div>
        )}

        {/* Keyed by stage, so that a change made above is read again below. */}
        {kindOf(workspace) === 'property' && <BuyerPanels key={`${lead.id}-${lead.stage}`} lead={lead} onLeadChanged={reload} />}

        <Panel title="Can we contact them?">
          <div className="relative overflow-x-auto">
            <table className="sheet min-w-[36rem]">
              <thead><tr><th>Channel</th><th>Consent</th><th>Right now</th><th><span className="sr-only">Action</span></th></tr></thead>
              <tbody>
                {CHANNELS.map((channel) => {
                  const consent = lead.consent[channel];
                  const verdict = verdicts[channel];
                  const canQueue = !lead.openTask && ['eligible', 'follow_up'].includes(lead.stage) && verdict.blockers.every((b) => WAITABLE.includes(b));
                  return (
                    <tr key={channel}>
                      <td className="font-medium text-ink">{CHANNEL_LABEL[channel]}</td>
                      <td>
                        {consent.status === 'unknown' ? 'None' : consent.status === 'granted' ? 'Agreed' : 'Opted out'}
                        {consent.source && <span className="block text-[13px] text-muted">{consent.source} · {formatDay(consent.capturedAt, workspace.timezone)}</span>}
                      </td>
                      <td>
                        {verdict.allowed ? <span className="font-medium text-accent">Yes</span> : (
                          <ul className="text-[13px]">
                            {verdict.blockers.map((b) => <li key={b}>{BLOCKER_LABEL[b] ?? b}</li>)}
                            {verdict.nextAllowedAt && <li className="text-muted">Opens {when(verdict.nextAllowedAt)}</li>}
                          </ul>
                        )}
                      </td>
                      <td className="text-right">
                        {canQueue && <Button busy={action.busy} onClick={() => void post('/queue', { channel })}>Add to queue</Button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Record consent">
            <form onSubmit={recordConsent} className="grid gap-3 p-4 sm:grid-cols-2">
              <Field label="Channel">
                <select name="channel" className="control">{CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}</select>
              </Field>
              <Field label="Answer">
                <select name="answer" className="control">
                  <option value="withdrawn">Opted out</option>
                  {canManage && <option value="granted">Agreed to contact</option>}
                </select>
              </Field>
              <Field label="Where it came from"><input name="source" required minLength={2} maxLength={200} placeholder="Phone call, signed form…" className="control" /></Field>
              <Field label="Evidence" hint="Required for an agreement"><input name="evidence" maxLength={1000} className="control" /></Field>
              <div className="sm:col-span-2"><Button type="submit" tone="primary" busy={action.busy}>Save</Button></div>
            </form>
          </Panel>

          <Panel title="Details">
            <dl className="grid grid-cols-[7rem_1fr] gap-y-2 p-4">
              <dt className="text-muted">Source</dt><dd>{lead.source ?? '—'}</dd>
              <dt className="text-muted">Notes</dt><dd className="whitespace-pre-wrap break-words">{lead.notes ?? '—'}</dd>
              <dt className="text-muted">Added</dt><dd>{when(lead.createdAt)}</dd>
            </dl>
            <form
              key={lead.timezone ?? ''}
              onSubmit={(e) => {
                e.preventDefault();
                const timezone = String(new FormData(e.currentTarget).get('timezone')).trim();
                void post('', { timezone: timezone || null }, 'PATCH');
              }}
              className="flex flex-wrap items-end gap-2 border-t border-line p-4"
            >
              <Field label="Their time zone" hint="Only needed if it differs from yours">
                <input name="timezone" defaultValue={lead.timezone ?? ''} placeholder="Asia/Dubai" className="control" />
              </Field>
              <Button type="submit" busy={action.busy}>Save</Button>
            </form>
          </Panel>
        </div>

        {lead.stage === 'do_not_contact' ? (
          canManage && <div><Button busy={action.busy} onClick={() => void post('/recheck')}>Check the rules again</Button></div>
        ) : (
          <Panel title="Stop all contact">
            <form onSubmit={stopContact} className="flex flex-wrap items-end gap-2 p-4">
              <Field label="Reason"><input name="reason" required minLength={2} maxLength={300} className="control w-72 max-w-full" /></Field>
              <Button type="submit" tone="danger" busy={action.busy}>Add to do-not-contact list</Button>
            </form>
          </Panel>
        )}

        <Panel title="History">
          <ol>
            {[...lead.stageHistory].reverse().map((event, i) => (
              <li key={`${event.at}-${i}`} className="grid gap-x-4 border-b border-line px-4 py-2.5 last:border-b-0 sm:grid-cols-[10rem_1fr_1fr]">
                <span className="font-mono text-[13px] text-muted">{when(event.at)}</span>
                <span className="text-ink">{STAGE_LABEL[event.to]}</span>
                <span className="text-muted">{stageReason(event.reason)}</span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </>
  );
}
