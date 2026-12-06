'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useField } from '@/components/field/data';
import { Notice, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/useLoad';

export default function Demos() {
  const { options } = useField();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [opening, setOpening] = useState('');

  const open = (industry: string) => {
    setOpening(industry);
    void run(async () => {
      const made = await api<{ workspaceId: string }>('/sales/demo', { method: 'POST', body: { industry } });
      router.push(`/w/${made.workspaceId}/agents`);
    });
  };

  return (
    <>
      <PageHeader title="Show a business" note="A practice account with Lakshmi set up for their kind of work. The contacts are invented and nobody can be called." />
      {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {options.industries.map((i) => (
          <li key={i.id}>
            <button type="button" disabled={busy} onClick={() => open(i.id)} className="panel block w-full px-5 py-5 text-left hover:border-gold disabled:opacity-60">
              <span className="name block">{i.label}</span>
              <span className="mt-1 block text-[13px] font-semibold text-accent">{busy && opening === i.id ? 'Opening…' : 'Open demo'}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
