'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { longDay } from '@/components/book/time';
import { Loading } from '@/components/gate';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { DAYS, fromClock, toClock } from '@/lib/text';
import type { Calendar, HourRange } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

// Monday first, which is how a working week is read.
const WEEK = [1, 2, 3, 4, 5, 6, 0];

const blank = (): HourRange[] => [1, 2, 3, 4, 5, 6].map((day) => ({ day, start: 600, end: 1080 }));

/** A morning and, for those who break for lunch, an evening on each working day. */
function Hours({ hours }: { hours: HourRange[] }) {
  return (
    <div className="space-y-2 sm:col-span-2">
      <p className="text-[13px] font-medium text-ink">Working hours</p>
      <p className="text-[12.5px] text-muted">Leave a day empty if closed. Use the second pair for a session after a break.</p>
      {WEEK.map((day) => {
        const ranges = hours.filter((h) => h.day === day).sort((a, b) => a.start - b.start);
        return (
          <div key={day} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="w-10 font-medium text-ink">{DAYS[day]}</span>
            {[0, 1].map((n) => (
              <span key={n} className="flex items-center gap-1.5">
                <input type="time" step={300} name={`${day}-${n}-start`} aria-label={`${DAYS[day]} session ${n + 1} from`} defaultValue={ranges[n] ? toClock(ranges[n].start) : ''} className="control w-32" />
                <span className="text-muted">to</span>
                <input type="time" step={300} name={`${day}-${n}-end`} aria-label={`${DAYS[day]} session ${n + 1} to`} defaultValue={ranges[n] ? toClock(ranges[n].end) : ''} className="control w-32" />
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function readHours(form: FormData): HourRange[] {
  return WEEK.flatMap((day) => [0, 1].flatMap((n) => {
    const start = String(form.get(`${day}-${n}-start`) ?? '');
    const end = String(form.get(`${day}-${n}-end`) ?? '');
    if (!start && !end) return [];
    if (!start || !end) throw new Error(`${DAYS[day]}: fill both times, or leave both empty.`);
    const range = { day, start: fromClock(start), end: fromClock(end) };
    if (range.end <= range.start) throw new Error(`${DAYS[day]}: the end must come after the start.`);
    return [range];
  }));
}

function Editor({ calendar, onSaved, onClose }: { calendar: Calendar | null; onSaved: () => Promise<void>; onClose: () => void }) {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const hours = readHours(form);
      if (!hours.length) throw new Error('Add working hours for at least one day.');
      await api(`${base}/calendars${calendar ? `/${calendar.id}` : ''}`, {
        method: calendar ? 'PUT' : 'POST',
        body: { name: String(form.get('name')).trim(), slotMinutes: Number(form.get('slot')), hours, agentBooks: form.get('agentBooks') === 'on' },
      });
      await onSaved();
    });
  }

  return (
    <Panel title={calendar ? `Change ${calendar.name}` : 'Add a calendar'}>
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Doctor, room or person" hint="Whoever sees one visitor at a time"><input name="name" required minLength={2} maxLength={80} defaultValue={calendar?.name} className="control" /></Field>
        <Field label="Length of one appointment (minutes)"><input name="slot" type="number" required min={5} max={240} step={5} defaultValue={calendar?.slotMinutes ?? 30} className="control" /></Field>
        <Hours hours={calendar?.hours ?? blank()} />
        <label className="flex items-start gap-2 sm:col-span-2">
          <input type="checkbox" name="agentBooks" defaultChecked={calendar?.agentBooks ?? true} className="mt-1" />
          <span>
            <span className="block font-medium text-ink">The assistant may book into this calendar</span>
            <span className="block text-[12.5px] text-muted">A caller can then book, move and cancel without anyone confirming. Switched off, the assistant only takes a message.</span>
          </span>
        </label>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" tone="primary" busy={busy}>Save calendar</Button>
          <Button onClick={onClose}>Close</Button>
        </div>
      </form>
    </Panel>
  );
}

function Card({ calendar, onEdit, onChanged }: { calendar: Calendar; onEdit: () => void; onChanged: () => Promise<void> }) {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();
  const [closing, setClosing] = useState(false);
  const summary = WEEK.filter((d) => calendar.hours.some((h) => h.day === d))
    .map((d) => `${DAYS[d]} ${calendar.hours.filter((h) => h.day === d).sort((a, b) => a.start - b.start).map((h) => `${toClock(h.start)}–${toClock(h.end)}`).join(', ')}`);

  const post = (url: string, body?: unknown) => run(async () => {
    await api(`${base}/calendars/${calendar.id}/${url}`, { method: 'POST', body });
    await onChanged();
  });

  return (
    <Panel title={calendar.name} note={`${calendar.slotMinutes} minutes each · ${calendar.agentBooks ? 'the assistant may book' : 'staff book only'}`}>
      <div className="space-y-3 p-5">
        <ul className="text-[13px]">{summary.map((line) => <li key={line}>{line}</li>)}</ul>
        {calendar.daysOff.length > 0 && (
          <div>
            <p className="text-[12.5px] font-medium text-muted">Closed days</p>
            <ul>
              {calendar.daysOff.map((o) => (
                <li key={o.day} className="flex flex-wrap items-center justify-between gap-2 py-1">
                  <span>{longDay(o.day)}{o.reason && ` · ${o.reason}`}</span>
                  <Button busy={busy} className="min-h-9 px-3" onClick={() => void post('days-off/remove', { day: o.day })}>Open again</Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={onEdit}>Change</Button>
          {!closing && <Button tone="danger" onClick={() => setClosing(true)}>Remove</Button>}
          {closing && (
            <>
              <Button tone="danger" busy={busy} onClick={() => void post('close')}>Confirm removal</Button>
              <Button onClick={() => setClosing(false)}>Keep it</Button>
            </>
          )}
        </div>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Panel>
  );
}

export default function Calendars() {
  const { base, path, canManage } = useWorkspace();
  const { data, error, reload } = useLoad(useCallback(() => api<Calendar[]>(`${base}/calendars`), [base]));
  const [editing, setEditing] = useState<string | null>(null);
  const chosen = data?.find((c) => c.id === editing) ?? null;

  if (!canManage) return <Notice>Only owners and managers change calendars.</Notice>;

  return (
    <>
      <PageHeader
        title="Calendars and working hours"
        note="Your assistant offers only the times that are free here."
        actions={<Link href={`${path}/appointments`} className="link">Back to appointments</Link>}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          {data.length > 0 && (
            <div className="grid items-start gap-6 lg:grid-cols-2">
              {data.map((c) => <Card key={c.id} calendar={c} onEdit={() => setEditing(c.id)} onChanged={reload} />)}
            </div>
          )}
          {editing === null && data.length > 0 ? (
            <Button tone="primary" onClick={() => setEditing('new')}>Add a calendar</Button>
          ) : (
            <Editor key={editing ?? 'first'} calendar={chosen} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await reload(); }} />
          )}
        </div>
      )}
    </>
  );
}
