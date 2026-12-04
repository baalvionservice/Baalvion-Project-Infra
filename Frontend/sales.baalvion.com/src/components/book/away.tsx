'use client';

import { useState } from 'react';
import { Button, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { DayBook } from '@/lib/types';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { addDays, longDay, todayIn } from './time';

/** "I am not free that day", in one step, for one person's calendar or for everyone. */
interface Props {
  calendars: DayBook['calendars'];
  label: string;
  onDone: (day: string) => Promise<void>;
}

export function Away({ calendars, label, onDone }: Props) {
  const { workspace, base } = useWorkspace();
  const { busy, error, run } = useAction();
  const today = todayIn(workspace.timezone);
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(addDays(today, 1));
  const [done, setDone] = useState('');

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const who = String(form.get('who'));
    const reason = String(form.get('reason') ?? '').trim();
    void run(async () => {
      let affected = 0;
      for (const calendar of calendars.filter((c) => who === 'all' || c.id === who)) {
        const result = await api<{ affected: string[] }>(`${base}/calendars/${calendar.id}/days-off`, { method: 'POST', body: { day, reason } });
        affected += result.affected.length;
      }
      setOpen(false);
      setDone(`${longDay(day)} is closed. ${affected === 0 ? 'Nobody was booked.' : `${affected} ${affected === 1 ? 'person needs' : 'people need'} a new time: see the list below.`}`);
      await onDone(day);
    });
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button tone="primary" onClick={() => { setOpen(true); setDone(''); }}>{label}</Button>
        {done && <Notice>{done}</Notice>}
      </div>
    );
  }

  return (
    <Panel title="Close a day" note="No new bookings are taken for it. People already booked are listed as needing a new time.">
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Who is not free?">
          <select name="who" className="control">
            {calendars.length > 1 && <option value="all">Everyone</option>}
            {calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Which day?"><input type="date" required min={today} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="control" /></Field>
        <div className="flex gap-2 sm:col-span-2">
          <Button onClick={() => setDay(today)}>Today</Button>
          <Button onClick={() => setDay(addDays(today, 1))}>Tomorrow</Button>
        </div>
        <div className="sm:col-span-2"><Field label="Reason" hint="Optional. For your team only; callers are not told it."><input name="reason" maxLength={200} className="control" /></Field></div>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" tone="primary" busy={busy}>Close that day</Button>
          <Button onClick={() => setOpen(false)}>Never mind</Button>
        </div>
      </form>
    </Panel>
  );
}
