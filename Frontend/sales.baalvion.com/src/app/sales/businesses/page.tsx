'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useField } from '@/components/field/data';
import { BusinessRow } from '@/components/field/list';
import { stepOf, STEP_LABEL, type Step } from '@/components/field/pipeline';
import { ButtonLink, Empty, PageHeader } from '@/components/ui';

export default function Businesses() {
  const { customers, options } = useField();
  const asked = useSearchParams().get('stage');
  const stage = asked && asked in STEP_LABEL ? (asked as Step) : null;
  const [area, setArea] = useState('');
  const [wanted, setWanted] = useState('');
  const areas = [...new Set(customers.map((c) => c.area))].sort((a, b) => a.localeCompare(b));
  const needle = wanted.trim().toLowerCase();
  const shown = customers.filter((c) =>
    (!stage || stepOf(c) === stage) && (!area || c.area === area) &&
    (!needle || `${c.businessName} ${c.contactName} ${c.contactPhone ?? ''}`.toLowerCase().includes(needle)));

  return (
    <>
      <PageHeader title={stage ? STEP_LABEL[stage] : 'My businesses'} note={`${shown.length} of ${customers.length}`} actions={<ButtonLink href="/sales/businesses/new">Add a visit</ButtonLink>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <input type="search" aria-label="Find a business" placeholder="Name, person or phone" value={wanted} onChange={(e) => setWanted(e.target.value)} className="control max-w-sm" />
        {areas.length > 1 && (
          <select aria-label="Area" value={area} onChange={(e) => setArea(e.target.value)} className="control w-48">
            <option value="">All areas</option>
            {areas.map((a) => <option key={a}>{a}</option>)}
          </select>
        )}
      </div>
      <div className="panel">
        {shown.length === 0 ? <Empty>{customers.length === 0 ? 'No businesses yet. Add the first one you visit.' : 'None match.'}</Empty> : (
          <ul className="divide-y divide-line">{shown.map((c) => <BusinessRow key={c.id} customer={c} options={options} />)}</ul>
        )}
      </div>
    </>
  );
}
