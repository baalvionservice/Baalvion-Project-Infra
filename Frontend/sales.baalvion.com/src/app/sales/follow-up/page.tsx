'use client';

import { useField } from '@/components/field/data';
import { BusinessRow } from '@/components/field/list';
import { chases } from '@/components/field/pipeline';
import { Empty, PageHeader } from '@/components/ui';

export default function FollowUp() {
  const { customers, options } = useField();
  const slipping = chases(customers);

  return (
    <>
      <PageHeader title="Follow up" note="Links about to run out, visits that have passed, and businesses with no next step." />
      <div className="panel">
        {slipping.length === 0 ? <Empty>Nothing is waiting on you.</Empty> : (
          <ul className="divide-y divide-line">{slipping.map((s) => <BusinessRow key={s.customer.id} customer={s.customer} options={options} note={s.reason} action={s.action} />)}</ul>
        )}
      </div>
    </>
  );
}
