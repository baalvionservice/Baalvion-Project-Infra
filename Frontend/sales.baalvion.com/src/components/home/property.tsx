'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { Away } from '@/components/book/away';
import { longDay } from '@/components/book/time';
import { Waiting } from '@/components/book/waiting';
import { Loading } from '@/components/gate';
import { DealRow, HandoverRow, RankedRow } from '@/components/property/rows';
import { NeedsYou } from '@/components/report/attention';
import { ButtonLink, Empty, Figures, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { date, type Overview, type WaitingHandover } from '@/lib/property';
import { AWAY } from '@/lib/sector';
import { leadName } from '@/lib/text';
import type { DayBook, DayReport, Stage, Summary } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { arrivals, AssistantToday, BookedToday, CallerMessages, freeTimes, nextArrival, useToday } from './shared';

const SHOWN = 6;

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

function Office({ office, waiting, onChanged }: { office: Overview; waiting: WaitingHandover[]; onChanged: () => Promise<void> }) {
  const { path } = useWorkspace();
  const { homes, requests } = office;
  return (
    <>
      {waiting.length > 0 && (
        <Panel title="Buyers waiting for your team">
          <ul className="divide-y divide-line">{waiting.slice(0, SHOWN).map((h) => <HandoverRow key={h.id} handover={h} onChanged={onChanged} />)}</ul>
          {waiting.length > SHOWN && <p className="border-t border-line px-5 py-3"><Link href={`${path}/buyers`} className="link">All {waiting.length} of them</Link></p>}
        </Panel>
      )}
      <Panel title="Ring these first">
        {office.priority.length === 0 ? <Empty>No buyer has said enough yet to be placed.</Empty> : <ul className="divide-y divide-line">{office.priority.map((b) => <RankedRow key={b.id} buyer={b} />)}</ul>}
        <p className="border-t border-line px-5 py-3"><Link href={`${path}/buyers`} className="link">The whole list</Link></p>
      </Panel>
      {office.stepsDue.length > 0 && (
        <Panel title="Next steps due">
          <ul className="divide-y divide-line">
            {office.stepsDue.map((s) => (
              <li key={s.leadId} className="px-5 py-3">
                <Link href={`${path}/leads/${s.leadId}`} className="name break-words underline-offset-4 hover:underline">{leadName({ ...s, email: null })}</Link>
                <span className="block break-words">{s.nextStep}</span>
                <span className="text-[12.5px] text-muted">Set for {date(s.nextStepOn)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title="Bookings in progress">
        {office.deals.length === 0 ? <Empty>No home is on hold or booked.</Empty> : <ul className="divide-y divide-line">{office.deals.slice(0, SHOWN).map((d) => <DealRow key={d.id} deal={d} />)}</ul>}
        <p className="border-t border-line px-5 py-3">
          <Link href={`${path}/bookings`} className="link">All bookings</Link>
          {requests.open > 0 && <span className="ml-4 text-[13px]">{requests.open} after-sale {requests.open === 1 ? 'request' : 'requests'} open{requests.overdue > 0 && <strong className="font-medium text-danger">, {requests.overdue} overdue</strong>}</span>}
        </p>
      </Panel>
      <Panel title="Your homes">
        {homes.total === 0 ? <Empty>No homes written down yet, so the assistant cannot suggest any. <Link href={`${path}/homes`} className="link">Add your homes</Link></Empty> : (
          <>
            <p className="px-5 py-3.5">{homes.available} free, {homes.quotable} of them approved for the assistant · {homes.held} on hold · {homes.booked} booked · {homes.sold} sold</p>
            <p className="border-t border-line px-5 py-3"><Link href={`${path}/homes`} className="link">All {homes.total} homes</Link></p>
          </>
        )}
      </Panel>
    </>
  );
}

export function PropertyHome() {
  const { workspace, base, path, canManage } = useWorkspace();
  const { today, book, report, messages, error: dayError, reload } = useToday();
  const leads = useLoad(useCallback(() => api<Summary>(`${base}/summary`), [base]));
  const office = useLoad(useCallback(async () => {
    const [overview, handovers] = await Promise.all([api<Overview>(`${base}/property/overview`), api<WaitingHandover[]>(`${base}/property/handoffs`)]);
    return { overview, waiting: handovers.filter((h) => h.status !== 'done') };
  }, [base]));
  const error = dayError ?? leads.error ?? office.error;
  const ready = book && report && messages && leads.data && office.data;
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
      {book && report && messages && leads.data && office.data && (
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
              <Office office={office.data.overview} waiting={office.data.waiting} onChanged={office.reload} />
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
