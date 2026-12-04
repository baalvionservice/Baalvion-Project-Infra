'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { Away } from '@/components/book/away';
import { Entry } from '@/components/book/entry';
import { longDay, timeIn, todayIn } from '@/components/book/time';
import { Waiting } from '@/components/book/waiting';
import { Loading } from '@/components/gate';
import { MessageRow } from '@/components/messageRow';
import { NeedsYou } from '@/components/report/attention';
import { Empty, Figures, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { CALL_STATUS_LABEL } from '@/lib/text';
import type { DayBook, DayReport, MessageBox } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const MESSAGES = 3;
const CALLS = 4;

const patients = (n: number) => `${n} ${n === 1 ? 'patient' : 'patients'}`;

/** Everyone booked for the day across all calendars, in the order they arrive. */
const arrivals = (book: DayBook) => book.calendars
  .flatMap((c) => c.appointments)
  .filter((a) => a.status !== 'cancelled' && a.status !== 'needs_new_time')
  .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

function summary(book: DayBook, timeZone: string) {
  const all = arrivals(book);
  if (!all.length) return 'Nobody is booked today.';
  const next = all.find((a) => a.status === 'booked' && new Date(a.startsAt) > new Date());
  return `${patients(all.length)} today${next ? ` · next is ${next.name} at ${timeIn(next.startsAt, timeZone)}` : ''}`;
}

function figures(book: DayBook, report: DayReport) {
  const { totals, booked, attention } = report;
  const free = book.calendars.reduce((n, c) => n + c.free.length, 0);
  return [
    { label: 'Patients today', value: arrivals(book).length, note: `${free} free ${free === 1 ? 'time' : 'times'} left` },
    { label: 'Calls answered by the assistant', value: totals.incomingAnswered, note: `of ${totals.incoming} that came in today` },
    { label: 'Booked by the assistant', value: booked.byAssistant, note: 'Appointments made today, for any day' },
    { label: 'Messages waiting', value: attention.messages, note: attention.urgent ? `${attention.urgent} urgent` : 'None urgent' },
  ];
}

function Patients({ book, day, onChanged }: { book: DayBook; day: string; onChanged: () => Promise<void> }) {
  const { path, canManage } = useWorkspace();
  const all = arrivals(book);
  const several = book.calendars.length > 1;
  const closed = book.calendars.filter((c) => c.dayOff !== null);

  return (
    <Panel title="Today’s patients">
      {closed.length > 0 && <p className="border-b border-line px-5 py-3 text-warn">Closed today: {closed.map((c) => c.name).join(', ')}</p>}
      {book.calendars.length === 0 && (
        <Empty>No calendar yet. {canManage ? <Link href={`${path}/appointments/calendars`} className="link">Add your working hours</Link> : 'Ask your manager to add one.'}</Empty>
      )}
      {book.calendars.length > 0 && all.length === 0 && <Empty>Nobody is booked. <Link href={`${path}/appointments`} className="link">Book someone in</Link></Empty>}
      {all.length > 0 && (
        <ul className="divide-y divide-line">
          {all.map((a) => (
            <Entry key={a.id} appointment={a} day={day} onChanged={onChanged}>
              {several && <p className="text-[12.5px] text-muted">With {a.calendarName}</p>}
            </Entry>
          ))}
        </ul>
      )}
      {book.calendars.length > 0 && <p className="border-t border-line px-5 py-3"><Link href={`${path}/appointments`} className="link">All appointments and other days</Link></p>}
    </Panel>
  );
}

function Messages({ box, onChanged }: { box: MessageBox; onChanged: () => Promise<void> }) {
  const { path } = useWorkspace();
  return (
    <Panel title="Messages from callers">
      {box.open.length === 0 ? <Empty>Nothing is waiting.</Empty> : (
        <ul className="divide-y divide-line">{box.open.slice(0, MESSAGES).map((m) => <MessageRow key={m.id} message={m} onChanged={onChanged} />)}</ul>
      )}
      <p className="border-t border-line px-5 py-3">
        <Link href={`${path}/messages`} className="link">{box.open.length > MESSAGES ? `All ${box.open.length} waiting messages` : 'All messages'}</Link>
      </p>
    </Panel>
  );
}

function Assistant({ report }: { report: DayReport }) {
  const { workspace, path, canManage } = useWorkspace();
  return (
    <Panel title="What your assistant did today">
      {report.calls.length === 0 ? <Empty>No calls yet today.</Empty> : (
        <ul className="divide-y divide-line">
          {report.calls.slice(0, CALLS).map((c) => (
            <li key={c.id} className="px-5 py-3">
              <p>
                <strong className="mr-3 font-semibold text-ink">{timeIn(c.startedAt, workspace.timezone)}</strong>
                <Link href={`${path}/records/${c.id}`} className="name underline-offset-4 hover:underline">{c.name ?? c.phone ?? 'Number not known'}</Link>
              </p>
              <p className="text-[12.5px] text-muted">{c.direction === 'inbound' ? 'Rang you' : c.source === 'manual' ? 'Dialled by hand' : 'Assistant rang'} · {CALL_STATUS_LABEL[c.status]}</p>
              {c.did.length > 0 && <ul className="mt-1 list-disc pl-5 text-[13px]">{c.did.map((line, i) => <li key={i} className="break-words">{line}</li>)}</ul>}
            </li>
          ))}
        </ul>
      )}
      {report.unanswered.length > 0 && (
        <div className="border-t border-line bg-ground/60 px-5 py-3">
          <p className="font-medium text-ink">Callers asked, and nothing is written yet</p>
          <ul className="list-disc pl-5 text-[13px]">{report.unanswered.slice(0, 3).map((q) => <li key={q.question} className="break-words">{q.question}</li>)}</ul>
          {canManage && <Link href={`${path}/knowledge`} className="link text-[13px]">Add the answers</Link>}
        </div>
      )}
      <p className="border-t border-line px-5 py-3"><Link href={`${path}/report`} className="link">Full report for the day</Link></p>
    </Panel>
  );
}

export function ClinicHome() {
  const { workspace, base, canManage } = useWorkspace();
  const today = todayIn(workspace.timezone);
  const book = useLoad(useCallback(() => api<DayBook>(`${base}/appointments?day=${today}`), [base, today]));
  const report = useLoad(useCallback(() => api<DayReport>(`${base}/report?day=${today}`), [base, today]));
  const messages = useLoad(useCallback(() => api<MessageBox>(`${base}/messages`), [base]));
  const error = book.error ?? report.error ?? messages.error;
  const changed = async () => { await Promise.all([book.reload(), report.reload(), messages.reload()]); };
  const ready = book.data && report.data && messages.data;

  return (
    <>
      <PageHeader title={longDay(today)} note={book.data ? summary(book.data, workspace.timezone) : undefined} />
      {error && <Notice tone="error">{error}</Notice>}
      {!ready && !error && <Loading />}
      {book.data && report.data && messages.data && (
        <div className="space-y-6">
          {canManage && book.data.calendars.length > 0 && <Away calendars={book.data.calendars} onDone={changed} />}
          {/* Urgent messages are repeated up here, where they cannot be missed on a phone. The rest is further down. */}
          <div className="empty:hidden"><NeedsYou attention={{ ...report.data.attention, messages: report.data.attention.urgent, needNewTime: 0 }} /></div>
          {book.data.needsNewTime.length > 0 && <Waiting appointments={book.data.needsNewTime} day={today} onChanged={changed} />}
          <Figures items={figures(book.data, report.data)} />
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Patients book={book.data} day={today} onChanged={changed} />
            <div className="space-y-6">
              <Messages box={messages.data} onChanged={changed} />
              <Assistant report={report.data} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
