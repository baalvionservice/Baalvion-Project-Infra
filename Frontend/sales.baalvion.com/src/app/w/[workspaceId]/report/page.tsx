'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { addDays, longDay, timeIn, todayIn } from '@/components/book/time';
import { Loading } from '@/components/gate';
import { Sources } from '@/components/property/sources';
import { TeamResults } from '@/components/property/team';
import { NeedsYou } from '@/components/report/attention';
import { Button, Empty, Figures, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { kindOf, type Kind } from '@/lib/sector';
import { CALL_STATUS_LABEL } from '@/lib/text';
import type { DayReport } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const minutes = (seconds: number) => (seconds === 0 ? '0' : String(Math.ceil(seconds / 60)));

function figures({ totals, booked, acted }: DayReport, kind: Kind) {
  return [
    { label: 'Calls that came in', value: totals.incoming, note: `${totals.incomingAnswered} answered by the assistant` },
    { label: 'Calls the assistant made', value: totals.outgoing, note: `${totals.outgoingAnswered} answered` },
    { label: kind === 'property' ? 'Site visits booked' : 'Appointments booked', value: booked.byAssistant + booked.byStaff, note: `${booked.byAssistant} by the assistant, ${booked.byStaff} by staff` },
    { label: 'Minutes talked', value: minutes(totals.talkSeconds), note: totals.unmeasured ? `${totals.unmeasured} calls had no measured length` : 'By the assistant' },
    { label: 'Moved on a call', value: acted.moved },
    { label: 'Cancelled on a call', value: acted.cancelled },
    { label: 'Messages taken', value: acted.messages },
    { label: 'Asked not to be called', value: acted.stopped, note: totals.byHand ? `${totals.byHand} calls were also dialled by hand` : undefined },
  ];
}

export default function Report() {
  const { workspace, base, path, canManage } = useWorkspace();
  const today = todayIn(workspace.timezone);
  const [day, setDay] = useState(today);
  const { data, error } = useLoad(useCallback(() => api<DayReport>(`${base}/report?day=${day}`), [base, day]));
  const report = data?.day === day ? data : null;

  return (
    <>
      <PageHeader title="Daily report" note={`${day === today ? 'Today so far, ' : ''}${longDay(day)}`} />
      <div className="mb-6 flex flex-wrap items-center gap-2 print:hidden">
        <Button onClick={() => setDay(addDays(day, -1))}>Earlier day</Button>
        <input type="date" aria-label="Day" max={today} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="control w-48" />
        {day < today && <Button onClick={() => setDay(addDays(day, 1))}>Next day</Button>}
        {day !== today && <Button onClick={() => setDay(today)}>Today</Button>}
        <Button onClick={() => window.print()}>Print</Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!report && !error && <Loading />}
      {report && (
        <div className="space-y-6">
          <NeedsYou attention={report.attention} />
          <Figures items={figures(report, kindOf(workspace))} />
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <Panel title="Questions nobody had written an answer to" note={`Asked in the ${report.unansweredDays} days up to this one`}>
              {report.unanswered.length === 0 ? <Empty>None recorded.</Empty> : (
                <>
                  <ul className="divide-y divide-line">
                    {report.unanswered.map((q) => (
                      <li key={q.question} className="flex justify-between gap-4 px-5 py-3">
                        <span className="break-words">{q.question}</span>
                        <span className="whitespace-nowrap text-muted">{q.times === 1 ? 'once' : `${q.times} times`}</span>
                      </li>
                    ))}
                  </ul>
                  {canManage && <p className="border-t border-line px-5 py-3 print:hidden"><Link href={`${path}/knowledge`} className="link">Add the answers</Link></p>}
                </>
              )}
            </Panel>
            <Panel title="Booked for the day after" note={longDay(report.nextDay)}>
              {report.coming.length === 0 ? <Empty>Nobody is booked.</Empty> : (
                <ul className="divide-y divide-line">
                  {report.coming.map((a) => (
                    <li key={a.id} className="px-5 py-3">
                      <strong className="mr-3 font-semibold text-ink">{timeIn(a.startsAt, workspace.timezone)}</strong><span className="name">{a.name}</span>
                      <span className="block text-[12.5px] text-muted">{a.calendarName}{a.source === 'agent' && ' · booked by the assistant'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          {kindOf(workspace) === 'property' && <Sources />}
          {kindOf(workspace) === 'property' && <TeamResults />}
          <Panel title="Calls">
            {report.calls.length === 0 ? <Empty>No calls on this day.</Empty> : (
              <ul className="divide-y divide-line">
                {report.calls.map((c) => (
                  <li key={c.id} className="grid gap-x-4 gap-y-1 px-5 py-3.5 sm:grid-cols-[5rem_1fr]">
                    <span className="font-semibold text-ink">{timeIn(c.startedAt, workspace.timezone)}</span>
                    <div className="min-w-0">
                      <p>
                        <Link href={`${path}/records/${c.id}`} className="name underline-offset-4 hover:underline">{c.name ?? c.phone ?? 'Number not known'}</Link>
                        <span className="ml-3 text-[12.5px] text-muted">{c.direction === 'inbound' ? 'Came in' : c.source === 'manual' ? 'Dialled by hand' : 'Assistant rang'} · {CALL_STATUS_LABEL[c.status]}</span>
                      </p>
                      {c.summary && <p className="break-words">{c.summary}</p>}
                      {c.did.length > 0 && <ul className="list-disc pl-5 text-[13px]">{c.did.map((line, i) => <li key={i} className="break-words">{line}</li>)}</ul>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
