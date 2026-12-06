import { cx } from '@baalvion/design';
import Link from 'next/link';
import { Figures, Panel } from '@/components/ui';
import { count } from '@/lib/text';
import type { BusinessActivity, SetupStep } from '@/lib/types';

export const STEPS: { id: SetupStep; label: string; help: string }[] = [
  { id: 'plan', label: 'On a plan', help: 'Put them on a plan below.' },
  { id: 'agent', label: 'Assistant published', help: 'The business publishes it under Agents.' },
  { id: 'knowledge', label: 'Information written', help: 'The business adds timings and fees under Knowledge.' },
  { id: 'calendar', label: 'Calendar open to the assistant', help: 'The business adds one under Appointments.' },
  { id: 'number', label: 'Phone number attached', help: 'Attach a rented number below.' },
  { id: 'approval', label: 'Approved to ring people', help: 'The business sends its papers; you approve them under Safety.' },
];

export const missing = (b: BusinessActivity) => STEPS.filter((s) => !b.setup[s.id]);

/** Things going wrong at a business that is worth a telephone call from us. */
export function troubles(b: BusinessActivity) {
  return [
    b.waiting.urgent > 0 && `${count(b.waiting.urgent, 'urgent message')} not dealt with`,
    b.waiting.toRing > 0 && `${count(b.waiting.toRing, 'person', 'people')} the assistant could not reschedule`,
    b.week.failed > 0 && `${count(b.week.failed, 'call')} failed in 7 days`,
  ].filter((t): t is string => t !== false);
}

export function SetupList({ business }: { business: BusinessActivity }) {
  const left = missing(business).length;
  return (
    <Panel title={left === 0 ? 'Set up: everything is in place' : `Set up: ${count(left, 'step')} left`}>
      <ul className="divide-y divide-line">
        {STEPS.map((s) => {
          const done = business.setup[s.id];
          return (
            <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-4 px-5 py-3">
              <span className={cx('border-l-[3px] pl-3 font-medium text-ink', done ? 'border-accent' : 'border-warn')}>{s.label}</span>
              <span className={cx('text-[13px]', done ? 'text-accent' : 'text-muted')}>{done ? 'Done' : s.help}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function WeekFigures({ business }: { business: BusinessActivity }) {
  const { week, waiting } = business;
  return (
    <Figures
      items={[
        { label: 'Calls in, 7 days', value: week.incoming, note: `${week.outgoing} made by the assistant` },
        { label: 'Booked by the assistant', value: week.booked, note: 'Last 7 days' },
        { label: 'Questions without an answer', value: week.unanswered, note: week.unanswered ? 'Their information needs more detail' : 'Last 7 days' },
        { label: 'Messages waiting for them', value: waiting.messages, note: waiting.urgent ? `${waiting.urgent} urgent` : 'None urgent' },
      ]}
    />
  );
}

export function HealthRow({ business }: { business: BusinessActivity }) {
  const left = missing(business);
  const wrong = troubles(business);
  return (
    <li className="grid gap-x-6 gap-y-2 px-5 py-4 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <Link href={`/businesses/${business.id}`} className="name underline-offset-4 hover:underline">{business.name}</Link>
        {business.live.length > 0 && <p className="text-[12.5px] font-medium text-accent">{count(business.live.length, 'call')} going on now</p>}
      </div>
      <p className="text-[13px]">
        {left.length === 0 ? <span className="text-accent">Fully set up</span> : <><span className="font-medium text-ink">Still to do: </span>{left.map((s) => s.label.toLowerCase()).join(', ')}</>}
      </p>
      <p className="text-[13px]">
        {wrong.length > 0 && <span className="block font-medium text-warn">{wrong.join(' · ')}</span>}
        <span className="text-muted">7 days: {count(business.week.incoming, 'call')} in, {business.week.outgoing} out, {business.week.booked} booked</span>
      </p>
    </li>
  );
}
