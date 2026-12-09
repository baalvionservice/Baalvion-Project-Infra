'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { dayAndTime, timeIn, todayIn } from '@/components/book/time';
import { Loading } from '@/components/gate';
import { Button, Empty, Field, Figures, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { CAMPAIGN_LABEL, comingByDay, dayName, download, OUTCOME_LABEL, reportRows, resultOf, toCsv, toRingBack, type Campaign, type Person } from '@/lib/campaigns';
import { formatDuration, leadName } from '@/lib/text';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const REFRESH_MS = 5_000;
const PAGE = 50;

const SHOW: { id: string; label: string; match: (p: Person) => boolean }[] = [
  { id: 'all', label: 'Everyone', match: () => true },
  { id: 'spoke', label: 'Spoken to', match: (p) => p.callStatus === 'completed' },
  { id: 'coming', label: 'Coming for a visit', match: (p) => Boolean(p.visitAt) },
  { id: 'interest', label: 'Interested or want a person', match: (p) => Boolean(p.wantsPerson || p.outcome === 'interested') },
  { id: 'back', label: 'To ring back', match: (p) => p.outcome === 'call_back' },
  { id: 'no', label: 'Not interested', match: (p) => p.outcome === 'not_interested' },
  { id: 'calling', label: 'On a call', match: (p) => p.state === 'calling' },
  { id: 'waiting', label: 'Waiting', match: (p) => p.state === 'waiting' },
  { id: 'missed', label: 'Not reached', match: (p) => p.state === 'done' && p.callStatus !== 'completed' },
  { id: 'blocked', label: 'Cannot be rung', match: (p) => p.state === 'blocked' },
];

function PersonRow({ person }: { person: Person }) {
  const { workspace, path } = useWorkspace();
  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <p className="min-w-0">
          <Link href={`${path}/leads/${person.leadId}`} className="name break-words underline-offset-4 hover:underline">{leadName({ fullName: person.name, phone: person.phone, email: null })}</Link>
          {person.name && <span className="ml-3 font-mono text-[13px] text-muted">{person.phone}</span>}
        </p>
        <p className="text-[13px]">
          <span className="font-medium text-ink">{resultOf(person)}</span>
          {person.durationSeconds !== null && <span className="ml-2 text-muted">{formatDuration(person.durationSeconds)}</span>}
          {person.callId && <Link href={`${path}/records/${person.callId}`} className="link ml-3">Conversation</Link>}
        </p>
      </div>
      {person.summary && <p className="break-words">{person.summary}</p>}
      {!person.summary && person.lastSaid && <p className="break-words">Last said: “{person.lastSaid}”</p>}
      {person.outcome && <p className="font-medium text-ink">{OUTCOME_LABEL[person.outcome]}{person.outcome === 'call_back' && person.callbackAt && ` · ${dayAndTime(person.callbackAt, workspace.timezone)}`}</p>}
      {person.wantsPerson && <p className="break-words font-medium text-accent">Wants a person: {person.wantsPerson}</p>}
      {person.visitAt && <p className="font-medium text-accent">Booked: {dayAndTime(person.visitAt, workspace.timezone)}</p>}
      {person.note && <p className="text-[12.5px] text-muted">{person.note}</p>}
    </li>
  );
}

function Before({ campaign }: { campaign: Campaign }) {
  const ready = campaign.readiness!;
  return (
    <Panel title="Before you start" note="Checked just now. Each rule is checked again at the moment of dialling.">
      <div className="space-y-3 p-5">
        <p><strong className="name">{ready.canRing}</strong> of {campaign.figures.waiting} waiting can be rung right now.</p>
        {ready.reasons.length > 0 && (
          <ul className="list-disc pl-5 text-[13px]">{ready.reasons.map((r) => <li key={r.reason}>{r.reason}: {r.count}</li>)}</ul>
        )}
        {ready.obstacles.map((o) => <Notice key={o} tone="warn">{o}</Notice>)}
      </div>
    </Panel>
  );
}

export default function CampaignPage() {
  const { campaignId } = useParams<{ campaignId: string }>();
  const { workspace, base, path, canManage } = useWorkspace();
  const url = `${base}/campaigns/${campaignId}`;
  const { data, error, reload } = useLoad(useCallback(async () => (canManage ? api<Campaign>(url) : null), [url, canManage]));
  const action = useAction();
  const [show, setShow] = useState('all');
  const [shown, setShown] = useState(PAGE);
  const [stopping, setStopping] = useState(false);
  const live = data?.status === 'running' || (data?.figures.calling ?? 0) > 0;

  useEffect(() => {
    if (!live) return undefined;
    const timer = setInterval(() => void reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [live, reload]);

  const change = (verb: 'start' | 'pause' | 'stop') => void action.run(async () => {
    try {
      await api(`${url}/${verb}`, { method: 'POST' });
      setStopping(false);
    } finally {
      await reload();
    }
  });

  if (!canManage) return <Notice>Only owners and managers see campaigns.</Notice>;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;
  const { figures, estimate, status } = data;
  const filter = SHOW.find((s) => s.id === show)!;
  const people = data.people.filter(filter.match);
  const canStart = (status === 'draft' || status === 'paused') && data.readiness?.obstacles.length === 0;

  return (
    <>
      <p className="mb-3 text-[13px]"><Link href={`${path}/campaigns`} className="link">All campaigns</Link></p>
      <PageHeader
        title={data.name}
        note={`${CAMPAIGN_LABEL[status]} · ${data.agentName} · up to ${data.linesInUse} calls at once${data.lines > data.linesInUse ? ` (you asked for ${data.lines}; the calling accounts allow ${data.linesInUse})` : ''}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {(status === 'draft' || status === 'paused') && <Button tone="primary" busy={action.busy} disabled={!canStart} onClick={() => change('start')}>{status === 'draft' ? 'Start calling' : 'Start again'}</Button>}
            {status === 'running' && <Button busy={action.busy} onClick={() => change('pause')}>Pause</Button>}
            {['draft', 'running', 'paused'].includes(status) && !stopping && <Button tone="danger" onClick={() => setStopping(true)}>Stop for good</Button>}
            {stopping && (
              <>
                <Button tone="danger" busy={action.busy} onClick={() => change('stop')}>Yes, stop</Button>
                <Button onClick={() => setStopping(false)}>Keep it</Button>
              </>
            )}
            <Button onClick={() => download(`${data.name}.csv`, toCsv(reportRows(data, workspace.timezone)))}>Download report</Button>
          </div>
        }
      />
      <div className="space-y-6">
        {action.error && <Notice tone="error">{action.error}</Notice>}
        {data.note && <Notice tone="warn">{data.note}</Notice>}
        {data.declaration && <Notice>{data.declaration}</Notice>}
        {data.sourceName && <Notice>Each new enquiry from “{data.sourceName}” joins this campaign while it is running, and is rung as soon as the rules allow.</Notice>}
        {data.readiness && <Before campaign={data} />}
        <Figures items={[
          { label: 'Rung', value: figures.dialled, note: `of ${figures.total} people` },
          { label: 'Spoken to', value: figures.spoken, note: `${figures.calling} on a call now` },
          { label: 'Interested', value: figures.interested, note: `${figures.visitBooked} with a visit or appointment` },
          { label: 'Still waiting', value: figures.waiting, note: `${figures.callBack} to ring back · ${figures.notInterested} not interested · ${figures.blocked} cannot be rung` },
        ]} />
        {estimate && status !== 'stopped' && (
          <p className="text-[13px] text-muted">
            Estimate for the rest: about {estimate.minutes} {estimate.minutes === 1 ? 'minute' : 'minutes'} with every line busy,
            at {formatDuration(estimate.secondsPerCall)} a call ({estimate.measured ? 'the average so far' : 'assumed until calls are measured'}).
            Calling hours, unanswered numbers and retries make it longer.
          </p>
        )}
        {(() => {
          const days = comingByDay(data.people, workspace.timezone);
          const back = toRingBack(data.people);
          const today = todayIn(workspace.timezone);
          if (!days.length && !back.length) return null;
          return (
            <div className="grid items-start gap-6 xl:grid-cols-2">
              <Panel title="Who is coming, and when" note="Visits and appointments booked on these calls">
                {days.length === 0 ? <Empty>Nobody has booked yet.</Empty> : days.map(({ day, list }) => (
                  <div key={day}>
                    <h3 className="border-b border-line bg-ground/60 px-5 py-2 font-sans text-[13px] font-semibold text-ink">{dayName(day, today)} · {list.length}</h3>
                    <ul className="divide-y divide-line">
                      {list.map((p) => (
                        <li key={p.leadId} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-2.5">
                          <span><strong className="mr-3 font-semibold text-ink">{timeIn(p.visitAt!, workspace.timezone)}</strong>{p.name ?? p.phone}</span>
                          <span className="font-mono text-[13px] text-muted">{p.phone}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </Panel>
              <Panel title="To ring back" note="People who asked to be rung at another time. The assistant rings them by itself.">
                {back.length === 0 ? <Empty>Nobody asked for a call back.</Empty> : (
                  <ul className="divide-y divide-line">
                    {back.map((p) => (
                      <li key={p.leadId} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-2.5">
                        <span>{p.name ?? p.phone}</span>
                        <span className="text-[13px] text-muted">{dayAndTime(p.callbackAt!, workspace.timezone)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          );
        })()}
        <Panel title="Each person">
          <div className="border-b border-line p-4">
            <div className="w-64 max-w-full">
              <Field label="Show">
                <select value={show} onChange={(e) => { setShow(e.target.value); setShown(PAGE); }} className="control">
                  {SHOW.map((s) => <option key={s.id} value={s.id}>{s.label} ({data.people.filter(s.match).length})</option>)}
                </select>
              </Field>
            </div>
          </div>
          {people.length === 0 ? <Empty>Nobody here.</Empty> : <ul className="divide-y divide-line">{people.slice(0, shown).map((p) => <PersonRow key={p.leadId} person={p} />)}</ul>}
          {people.length > shown && <div className="border-t border-line p-4"><Button onClick={() => setShown(shown + PAGE)}>Show more ({people.length - shown} left)</Button></div>}
        </Panel>
      </div>
    </>
  );
}
