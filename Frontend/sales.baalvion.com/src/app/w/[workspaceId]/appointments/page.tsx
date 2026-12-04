'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { CalendarColumn } from '@/components/book/column';
import { Entry } from '@/components/book/entry';
import { addDays, longDay, todayIn } from '@/components/book/time';
import { Loading } from '@/components/gate';
import { Button, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { DayBook } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export default function Appointments() {
  const { workspace, base, path, canManage } = useWorkspace();
  const today = todayIn(workspace.timezone);
  const [day, setDay] = useState(today);
  const { data, error, reload } = useLoad(useCallback(() => api<DayBook>(`${base}/appointments?day=${day}`), [base, day]));
  const shown = data?.day === day ? data : null;

  return (
    <>
      <PageHeader
        title="Appointments"
        note={`${day === today ? 'Today, ' : ''}${longDay(day)}`}
        actions={canManage && <Link href={`${path}/appointments/calendars`} className="link">Calendars and working hours</Link>}
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Button onClick={() => setDay(addDays(day, -1))}>Earlier day</Button>
        <input type="date" aria-label="Day" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="control w-48" />
        <Button onClick={() => setDay(addDays(day, 1))}>Next day</Button>
        {day !== today && <Button onClick={() => setDay(today)}>Today</Button>}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!shown && !error && <Loading />}
      {shown && (
        <div className="space-y-6">
          {shown.needsNewTime.length > 0 && (
            <Panel title="Needs a new time" note="These people were booked on a day that has since been closed. Tell them, then move them.">
              <ul className="divide-y divide-line">{shown.needsNewTime.map((a) => <Entry key={a.id} appointment={a} day={day} showDay onChanged={reload} />)}</ul>
            </Panel>
          )}
          {shown.calendars.length === 0 ? (
            <Notice>
              No calendar yet. {canManage ? <Link href={`${path}/appointments/calendars`} className="link">Add the first one</Link> : 'Ask your manager to add one.'}
            </Notice>
          ) : (
            <div className="grid items-start gap-6 xl:grid-cols-2">
              {shown.calendars.map((c) => <CalendarColumn key={`${c.id}-${day}`} column={c} day={day} onChanged={reload} />)}
            </div>
          )}
        </div>
      )}
    </>
  );
}
