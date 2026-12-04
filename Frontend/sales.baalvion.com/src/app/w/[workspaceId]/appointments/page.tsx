'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Away } from '@/components/book/away';
import { CalendarColumn } from '@/components/book/column';
import { addDays, longDay, todayIn } from '@/components/book/time';
import { Waiting } from '@/components/book/waiting';
import { Loading } from '@/components/gate';
import { Button, Notice, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { AWAY, kindOf } from '@/lib/sector';
import type { DayBook } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

export default function Appointments() {
  const { workspace, base, path, canManage } = useWorkspace();
  const today = todayIn(workspace.timezone);
  const kind = kindOf(workspace);
  const [day, setDay] = useState(today);
  const { data, error, reload } = useLoad(useCallback(() => api<DayBook>(`${base}/appointments?day=${day}`), [base, day]));
  const shown = data?.day === day ? data : null;

  return (
    <>
      <PageHeader
        title={kind === 'property' ? 'Site visits' : 'Appointments'}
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
          {canManage && shown.calendars.length > 0 && (
            <Away label={AWAY[kind]} calendars={shown.calendars} onDone={async (closed) => { if (closed === day) await reload(); else setDay(closed); }} />
          )}
          {shown.needsNewTime.length > 0 && <Waiting appointments={shown.needsNewTime} day={day} onChanged={reload} />}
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
