'use client';

import { useCallback, useState } from 'react';
import { Button, Field, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import type { Appointment } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { addDays, timeIn, todayIn } from './time';

/** Choose another day and one of its free times. */
export function Move({ appointment, startDay, onDone, onClose }: { appointment: Appointment; startDay: string; onDone: () => Promise<void>; onClose: () => void }) {
  const { workspace, base } = useWorkspace();
  const today = todayIn(workspace.timezone);
  const [day, setDay] = useState(startDay > today ? startDay : addDays(today, 1));
  const free = useLoad(useCallback(
    () => api<{ startsAt: string }[]>(`${base}/calendars/${appointment.calendarId}/free?day=${day}`),
    [base, appointment.calendarId, day],
  ));
  const { busy, error, run } = useAction();

  const choose = (startsAt: string) => run(async () => {
    await api(`${base}/appointments/${appointment.id}/move`, { method: 'POST', body: { startsAt } });
    await onDone();
  });

  return (
    <div className="mt-3 space-y-3 rounded-md border border-line bg-ground p-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label={`New day for ${appointment.name}`}><input type="date" min={today} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="control w-48" /></Field>
        <Button onClick={onClose}>Keep as it is</Button>
      </div>
      {free.data && free.data.length === 0 && <p className="text-muted">Nothing is free on that day.</p>}
      <div className="flex flex-wrap gap-2">
        {free.data?.map((s) => <Button key={s.startsAt} busy={busy} onClick={() => void choose(s.startsAt)}>{timeIn(s.startsAt, workspace.timezone)}</Button>)}
      </div>
      {(error || free.error) && <Notice tone="error">{error ?? free.error}</Notice>}
    </div>
  );
}
