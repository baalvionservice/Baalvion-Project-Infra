'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { Away } from '@/components/book/away';
import { longDay } from '@/components/book/time';
import { Waiting } from '@/components/book/waiting';
import { Loading } from '@/components/gate';
import { NeedsYou } from '@/components/report/attention';
import { ButtonLink, Empty, Figures, Notice, PageHeader, Panel, StageTag } from '@/components/ui';
import { api } from '@/lib/api';
import { AWAY } from '@/lib/sector';
import { leadName } from '@/lib/text';
import type { DayBook, DayReport, Lead, Stage, Summary } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { arrivals, AssistantToday, BookedToday, CallerMessages, freeTimes, nextArrival, useToday } from './shared';

const FOLLOWED = 6;

// The path a buyer takes, in the words a sales office uses.
const PATH: { stage: Stage; label: string }[] = [
  { stage: 'consent_pending', label: 'No consent yet' },
  { stage: 'eligible', label: 'Ready to call' },
  { stage: 'queued', label: 'In the call list' },
  { stage: 'connected', label: 'Spoken to' },
  { stage: 'qualified', label: 'Serious buyer' },
  { stage: 'follow_up', label: 'Follow up' },
  { stage: 'visit_booked', label: 'Visit booked' },
  { stage: 'visit_completed', label: 'Visited' },
  { stage: 'won', label: 'Bought' },
];

function summary(book: DayBook, timeZone: string) {
  const n = arrivals(book).length;
  if (!n) return 'No site visits today.';
  return `${n} site ${n === 1 ? 'visit' : 'visits'} today${nextArrival(book, timeZone)}`;
}

function figures(book: DayBook, report: DayReport, leads: Summary) {
  const { booked, attention } = report;
  const { due, later } = leads.queue;
  return [
    { label: 'Site visits today', value: arrivals(book).length, note: freeTimes(book) },
    { label: 'Leads due a call now', value: due, note: later ? `${later} more waiting for a later time` : 'None waiting for later' },
    { label: 'Booked by the assistant', value: booked.byAssistant, note: 'Visits arranged today, for any day' },
    { label: 'Messages waiting', value: attention.messages, note: attention.urgent ? `${attention.urgent} urgent` : 'None urgent' },
  ];
}

function Journey({ leads }: { leads: Summary }) {
  const { path } = useWorkspace();
  return (
    <Panel title="Where your buyers stand">
      <ul className="grid grid-cols-3 gap-px bg-line xl:grid-cols-9">
        {PATH.map((p) => (
          <li key={p.stage} className="bg-surface">
            <Link href={`${path}/leads?stage=${p.stage}`} className="block h-full px-3 py-3.5 hover:bg-ground">
              <span className="block font-display text-[26px] leading-tight text-ink">{leads.stages[p.stage] ?? 0}</span>
              <span className="block text-[12.5px] leading-snug text-muted">{p.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function FollowUp() {
  const { base, path } = useWorkspace();
  const load = useCallback(async () => {
    const pages = await Promise.all((['follow_up', 'qualified'] as Stage[]).map(
      (stage) => api<{ items: Lead[]; total: number }>(`${base}/leads?stage=${stage}&pageSize=${FOLLOWED}`),
    ));
    return { items: pages.flatMap((p) => p.items).slice(0, FOLLOWED), total: pages.reduce((n, p) => n + p.total, 0) };
  }, [base]);
  const { data, error } = useLoad(load);

  return (
    <Panel title="Buyers waiting for your team" note="Marked for follow-up or as serious">
      {error && <div className="p-5"><Notice tone="error">{error}</Notice></div>}
      {data && data.items.length === 0 && <Empty>Nobody is waiting.</Empty>}
      {data && data.items.length > 0 && (
        <ul className="divide-y divide-line">
          {data.items.map((lead) => (
            <li key={lead.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <Link href={`${path}/leads/${lead.id}`} className="name break-words underline-offset-4 hover:underline">{leadName(lead)}</Link>
                {lead.source && <p className="text-[12.5px] text-muted">From {lead.source}</p>}
              </div>
              <StageTag stage={lead.stage} />
            </li>
          ))}
        </ul>
      )}
      {data && data.total > data.items.length && <p className="border-t border-line px-5 py-3"><Link href={`${path}/leads`} className="link">All {data.total} of them under Leads</Link></p>}
    </Panel>
  );
}

export function PropertyHome() {
  const { workspace, base, path, canManage } = useWorkspace();
  const { today, book, report, messages, error: dayError, reload } = useToday();
  const leads = useLoad(useCallback(() => api<Summary>(`${base}/summary`), [base]));
  const error = dayError ?? leads.error;
  const ready = book && report && messages && leads.data;
  const total = leads.data ? Object.values(leads.data.stages).reduce((sum, n) => sum + (n ?? 0), 0) : 0;
  const unasked = leads.data?.stages.consent_pending ?? 0;

  return (
    <>
      <PageHeader
        title={longDay(today)}
        note={book ? summary(book, workspace.timezone) : undefined}
        actions={canManage && <ButtonLink href={`${path}/import`}>Add leads</ButtonLink>}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {!ready && !error && <Loading />}
      {book && report && messages && leads.data && (
        <div className="space-y-6">
          {canManage && book.calendars.length > 0 && <Away label={AWAY.property} calendars={book.calendars} onDone={reload} />}
          <div className="empty:hidden"><NeedsYou attention={{ ...report.attention, messages: report.attention.urgent, needNewTime: 0 }} /></div>
          {book.needsNewTime.length > 0 && <Waiting appointments={book.needsNewTime} day={today} onChanged={reload} />}
          <Figures items={figures(book, report, leads.data)} />
          {total === 0 ? (
            <Notice>No buyers added yet. {canManage ? <Link href={`${path}/import`} className="link">Add your first list</Link> : 'Ask a manager to add them.'}</Notice>
          ) : (
            <Journey leads={leads.data} />
          )}
          {unasked > 0 && (
            <Notice tone="warn">
              <Link href={`${path}/leads?stage=consent_pending`} className="underline underline-offset-4">
                {unasked} {unasked === 1 ? 'person has' : 'people have'} not agreed to be contacted, so they will not be called
              </Link>
            </Notice>
          )}
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="space-y-6">
              <BookedToday title="Today’s site visits" allLabel="All site visits and other days" book={book} day={today} onChanged={reload} />
              <FollowUp />
            </div>
            <div className="space-y-6">
              <CallerMessages box={messages} onChanged={reload} />
              <AssistantToday report={report} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
