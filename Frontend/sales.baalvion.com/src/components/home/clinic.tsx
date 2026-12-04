'use client';

import { Away } from '@/components/book/away';
import { longDay } from '@/components/book/time';
import { Waiting } from '@/components/book/waiting';
import { Loading } from '@/components/gate';
import { NeedsYou } from '@/components/report/attention';
import { Figures, Notice, PageHeader } from '@/components/ui';
import { AWAY } from '@/lib/sector';
import type { DayBook, DayReport } from '@/lib/types';
import { useWorkspace } from '@/lib/workspace';
import { arrivals, AssistantToday, BookedToday, CallerMessages, freeTimes, nextArrival, useToday } from './shared';

function summary(book: DayBook, timeZone: string) {
  const n = arrivals(book).length;
  if (!n) return 'Nobody is booked today.';
  return `${n} ${n === 1 ? 'patient' : 'patients'} today${nextArrival(book, timeZone)}`;
}

function figures(book: DayBook, report: DayReport) {
  const { totals, booked, attention } = report;
  return [
    { label: 'Patients today', value: arrivals(book).length, note: freeTimes(book) },
    { label: 'Calls answered by the assistant', value: totals.incomingAnswered, note: `of ${totals.incoming} that came in today` },
    { label: 'Booked by the assistant', value: booked.byAssistant, note: 'Appointments made today, for any day' },
    { label: 'Messages waiting', value: attention.messages, note: attention.urgent ? `${attention.urgent} urgent` : 'None urgent' },
  ];
}

export function ClinicHome() {
  const { workspace, canManage } = useWorkspace();
  const { today, book, report, messages, error, reload } = useToday();

  return (
    <>
      <PageHeader title={longDay(today)} note={book ? summary(book, workspace.timezone) : undefined} />
      {error && <Notice tone="error">{error}</Notice>}
      {!(book && report && messages) && !error && <Loading />}
      {book && report && messages && (
        <div className="space-y-6">
          {canManage && book.calendars.length > 0 && <Away label={AWAY.clinic} calendars={book.calendars} onDone={reload} />}
          {/* Urgent messages are repeated up here, where they cannot be missed on a phone. The rest is further down. */}
          <div className="empty:hidden"><NeedsYou attention={{ ...report.attention, messages: report.attention.urgent, needNewTime: 0 }} /></div>
          {book.needsNewTime.length > 0 && <Waiting appointments={book.needsNewTime} day={today} onChanged={reload} />}
          <Figures items={figures(book, report)} />
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <BookedToday title="Today’s patients" allLabel="All appointments and other days" book={book} day={today} onChanged={reload} />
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
