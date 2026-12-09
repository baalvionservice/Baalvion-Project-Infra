'use client';

import { cx } from '@baalvion/design';
import { useState } from 'react';
import { Button, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import type { Appointment } from '@/lib/types';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';
import { Move } from './move';
import { dayAndTime, STATUS_LABEL, timeIn } from './time';

interface Props {
  appointment: Appointment;
  day: string;
  showDay?: boolean;
  onChanged: () => Promise<void>;
  children?: React.ReactNode;
}

export function Entry({ appointment, day, showDay, onChanged, children }: Props) {
  const { workspace, base } = useWorkspace();
  const { busy, error, run } = useAction();
  const [moving, setMoving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const open = appointment.status === 'booked' || appointment.status === 'needs_new_time';
  const begun = new Date(appointment.startsAt) <= new Date();

  const close = (status: string) => run(async () => {
    await api(`${base}/appointments/${appointment.id}/close`, { method: 'POST', body: { status } });
    await onChanged();
  });

  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className={cx('min-w-0', appointment.status === 'cancelled' && 'text-muted line-through')}>
          <p><strong className="mr-3 font-semibold text-ink">{showDay ? dayAndTime(appointment.startsAt, workspace.timezone) : timeIn(appointment.startsAt, workspace.timezone)}</strong><span className="name">{appointment.name}</span></p>
          <p className="text-[12.5px] text-muted">
            <a href={`tel:${appointment.phone}`} className="underline underline-offset-2">{appointment.phone}</a>
            {showDay && ` · ${appointment.calendarName}`}
            {appointment.source === 'agent' && ' · booked by the assistant'}
          </p>
          {appointment.note && <p className="break-words text-[13px]">{appointment.note}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={cx('text-[12.5px] font-medium', appointment.status === 'needs_new_time' ? 'text-warn' : 'text-muted')}>{STATUS_LABEL[appointment.status]}</span>
          {open && begun && (
            <>
              <Button busy={busy} onClick={() => void close('attended')}>Came</Button>
              <Button busy={busy} onClick={() => void close('missed')}>Did not come</Button>
            </>
          )}
          {open && <Button onClick={() => { setMoving(true); setCancelling(false); }}>Move</Button>}
          {open && !cancelling && <Button tone="danger" onClick={() => setCancelling(true)}>Cancel</Button>}
          {open && cancelling && (
            <>
              <Button tone="danger" busy={busy} onClick={() => void close('cancelled')}>Confirm cancel</Button>
              <Button onClick={() => setCancelling(false)}>Keep</Button>
            </>
          )}
        </div>
      </div>
      {children && <div className="mt-2">{children}</div>}
      {moving && open && <Move appointment={appointment} startDay={day} onClose={() => setMoving(false)} onDone={async () => { setMoving(false); await onChanged(); }} />}
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}
