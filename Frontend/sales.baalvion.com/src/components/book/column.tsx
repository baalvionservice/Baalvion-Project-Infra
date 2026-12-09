'use client';

import { useState } from 'react';
import { Button, Empty, Field, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import type { DayBook } from '@/lib/types';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { Entry } from './entry';
import { timeIn, todayIn } from './time';

type Column = DayBook['calendars'][number];

function BookForm({ calendarId, startsAt, onDone, onClose }: { calendarId: string; startsAt: string; onDone: () => Promise<void>; onClose: () => void }) {
  const { workspace, base } = useWorkspace();
  const { busy, error, run } = useAction();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    void run(async () => {
      await api(`${base}/appointments`, {
        method: 'POST', body: { calendarId, startsAt, name: text('name'), phone: text('phone'), note: text('note') || undefined, mayCall: form.get('mayCall') === 'on' || undefined },
      });
      await onDone();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 border-t border-line bg-ground p-5 sm:grid-cols-2">
      <p className="name sm:col-span-2">Book {timeIn(startsAt, workspace.timezone)}</p>
      <Field label="Name"><input name="name" autoFocus required minLength={2} maxLength={120} className="control" /></Field>
      <Field label="Phone"><input name="phone" type="tel" required minLength={6} maxLength={30} className="control" /></Field>
      <div className="sm:col-span-2"><Field label="What is it for?" hint="Optional"><input name="note" maxLength={500} className="control" /></Field></div>
      <label className="flex items-start gap-2 sm:col-span-2"><input type="checkbox" name="mayCall" className="mt-1" />They agree to a call if the time has to change</label>
      {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" tone="primary" busy={busy}>Book</Button>
        <Button onClick={onClose}>Close</Button>
      </div>
    </form>
  );
}

function DayOff({ column, day, onChanged }: { column: Column; day: string; onChanged: () => Promise<void> }) {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  const url = `${base}/calendars/${column.id}/days-off`;
  const booked = column.appointments.filter((a) => a.status === 'booked' && new Date(a.startsAt) > new Date()).length;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
    void run(async () => {
      await api(url, { method: 'POST', body: { day, reason } });
      setAsking(false);
      await onChanged();
    });
  }

  const open = () => run(async () => {
    await api(`${url}/remove`, { method: 'POST', body: { day } });
    await onChanged();
  });

  return (
    <div className="border-t border-line px-5 py-3">
      {column.dayOff !== null && <Button busy={busy} onClick={() => void open()}>Open this day again</Button>}
      {column.dayOff === null && !asking && <Button tone="danger" onClick={() => setAsking(true)}>Not available this day</Button>}
      {column.dayOff === null && asking && (
        <form onSubmit={submit} className="space-y-3">
          <p>{booked === 0 ? 'Nobody is booked. The day will be closed.' : `${booked} ${booked === 1 ? 'person is' : 'people are'} booked and will be listed as needing a new time.`}</p>
          <Field label="Reason" hint="Optional"><input name="reason" maxLength={200} className="control" /></Field>
          <div className="flex gap-2">
            <Button type="submit" tone="danger" busy={busy}>Close the day</Button>
            <Button onClick={() => setAsking(false)}>Keep it open</Button>
          </div>
        </form>
      )}
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </div>
  );
}

export function CalendarColumn({ column, day, onChanged }: { column: Column; day: string; onChanged: () => Promise<void> }) {
  const { workspace, canManage } = useWorkspace();
  const [chosen, setChosen] = useState<string | null>(null);
  const coming = column.appointments.filter((a) => a.status !== 'needs_new_time');
  const note = column.dayOff !== null
    ? `Not available${column.dayOff ? `: ${column.dayOff}` : ''}`
    : `${coming.filter((a) => a.status !== 'cancelled').length} booked · ${column.free.length} free`;

  return (
    <Panel title={column.name} note={note}>
      {coming.length === 0 ? <Empty>No bookings.</Empty> : (
        <ul className="divide-y divide-line">{coming.map((a) => <Entry key={a.id} appointment={a} day={day} onChanged={onChanged} />)}</ul>
      )}
      {column.free.length > 0 && (
        <div className="border-t border-line px-5 py-4">
          <p className="mb-2 text-[12.5px] font-medium text-muted">Free times. Tap one to book it.</p>
          <div className="flex flex-wrap gap-2">
            {column.free.map((startsAt) => (
              <Button key={startsAt} tone={chosen === startsAt ? 'primary' : 'plain'} className="min-h-10 px-3" onClick={() => setChosen(startsAt)}>
                {timeIn(startsAt, workspace.timezone)}
              </Button>
            ))}
          </div>
        </div>
      )}
      {chosen && column.free.includes(chosen) && (
        <BookForm key={chosen} calendarId={column.id} startsAt={chosen} onClose={() => setChosen(null)} onDone={async () => { setChosen(null); await onChanged(); }} />
      )}
      {canManage && day >= todayIn(workspace.timezone) && <DayOff column={column} day={day} onChanged={onChanged} />}
    </Panel>
  );
}
