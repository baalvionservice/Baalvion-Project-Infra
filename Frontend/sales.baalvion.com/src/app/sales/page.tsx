'use client';

import Link from 'next/link';
import { useField } from '@/components/field/data';
import { BusinessRow } from '@/components/field/list';
import { chases, clock, stepOf, STEP_LABEL, visitsAhead, visitsToday, type Step } from '@/components/field/pipeline';
import { ButtonLink, Empty, PageHeader, Panel } from '@/components/ui';

const FUNNEL: { step: Step; note: string }[] = [
  { step: 'visited', note: 'seen once' },
  { step: 'interested', note: 'want to hear more' },
  { step: 'link', note: 'waiting to sign up' },
  { step: 'joined', note: 'now customers' },
];

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Today() {
  const { me, customers, options } = useField();
  const first = me.salesperson?.name.split(' ')[0];
  const today = visitsToday(customers);
  const later = visitsAhead(customers).slice(0, 3);
  const slipping = chases(customers);
  const summary = today.length === 0 ? 'No visit planned today.' : today.length === 1 ? 'One visit planned today.' : `${today.length} visits planned today.`;

  return (
    <>
      <PageHeader
        title={`${greeting()}${first ? `, ${first}` : ''}.`}
        note={summary}
        actions={<div className="flex gap-3"><ButtonLink href="/sales/demos" tone="plain">Open a demo</ButtonLink><ButtonLink href="/sales/businesses/new">Add a visit</ButtonLink></div>}
      />
      <div className="space-y-8">
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {FUNNEL.map((f) => (
            <li key={f.step}>
              <Link href={`/sales/businesses?stage=${f.step}`} className="panel block border-t-[3px] border-t-accent px-5 py-4 hover:border-gold">
                <span className="block text-[12.5px] font-medium text-muted">{STEP_LABEL[f.step]}</span>
                <span className="block font-display text-[32px] leading-tight text-ink">{customers.filter((c) => stepOf(c) === f.step).length}</span>
                <span className="block text-[12.5px] text-muted">{f.note}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="grid gap-8 xl:grid-cols-2">
          <Panel title="Today’s visits">
            {today.length === 0 ? <Empty>Nothing planned. Open a business and choose its next visit.</Empty> : (
              <ul className="divide-y divide-line">{today.map((c) => <BusinessRow key={c.id} customer={c} options={options} note={`At ${clock(c.nextVisitAt!)}`} />)}</ul>
            )}
            {later.length > 0 && (
              <>
                <h3 className="border-y border-line bg-ground/60 px-5 py-2 font-sans text-[12.5px] font-medium text-muted">Coming next</h3>
                <ul className="divide-y divide-line">{later.map((c) => <BusinessRow key={c.id} customer={c} options={options} />)}</ul>
              </>
            )}
          </Panel>
          <Panel title="Follow up">
            {slipping.length === 0 ? <Empty>Nothing is waiting on you.</Empty> : (
              <ul className="divide-y divide-line">{slipping.slice(0, 5).map((s) => <BusinessRow key={s.customer.id} customer={s.customer} options={options} note={s.reason} action={s.action} />)}</ul>
            )}
            {slipping.length > 5 && <p className="border-t border-line px-5 py-3"><Link href="/sales/follow-up" className="link">See all {slipping.length}</Link></p>}
          </Panel>
        </div>
      </div>
    </>
  );
}
