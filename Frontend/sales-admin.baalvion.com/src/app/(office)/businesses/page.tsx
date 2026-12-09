'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { BusinessTable } from '@/components/businesses';
import { Loading } from '@/components/gate';
import { ButtonLink, Notice, PageHeader } from '@/components/ui';
import { useDesk } from '@/lib/desk';
import { count } from '@/lib/text';

function List() {
  const wanted = useSearchParams().get('q') ?? '';
  const { overview, error } = useDesk();
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!overview) return <Loading />;
  const found = overview.accounts.filter((a) => a.name.toLowerCase().includes(wanted.toLowerCase()));

  return (
    <>
      <p className="mb-3 text-muted">{wanted ? `${count(found.length, 'business', 'businesses')} matching “${wanted}”` : count(found.length, 'business', 'businesses')}. Demo accounts are not listed.</p>
      <div className="panel"><BusinessTable accounts={found} empty={wanted ? 'No business has that name.' : 'No business has joined yet.'} /></div>
    </>
  );
}

export default function Businesses() {
  return (
    <>
      <PageHeader title="Businesses" note="Every customer, the plan they are on and how much of it they have used." actions={<ButtonLink href="/businesses/new">Add a business</ButtonLink>} />
      <Suspense fallback={<Loading />}><List /></Suspense>
    </>
  );
}
