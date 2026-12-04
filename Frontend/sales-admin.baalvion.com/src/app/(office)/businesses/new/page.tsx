'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { SectorOptions } from '@/components/sectors';
import { Button, Field, Notice, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Sector } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

export default function NewBusiness() {
  const { userId } = useAuth();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const sectors = useLoad(useCallback(() => api<Sector[]>('/platform/sectors'), []));

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const demo = form.get('demo') === 'on';
    void run(async () => {
      const made = await api<{ id: string }>('/workspaces', {
        method: 'POST',
        body: {
          name: String(form.get('name')).trim(), industry: form.get('industry'),
          ownerUserId: String(form.get('owner')).trim(), isDemo: demo,
        },
      });
      router.push(`/businesses/${made.id}`);
    });
  }

  return (
    <>
      <PageHeader title="Add a business" note="Use this when you set an account up yourself. A business your salesperson visits joins through their own sign-up link." />
      <form onSubmit={submit} className="panel max-w-xl space-y-5 p-6">
        <Field label="Business name"><input name="name" required minLength={2} maxLength={120} className="control" /></Field>
        <Field label="Kind of business">
          <select name="industry" required defaultValue="" className="control">
            <option value="" disabled>Choose one</option>
            <SectorOptions sectors={sectors.data ?? []} />
          </select>
        </Field>
        <Field label="Owner’s account ID" hint="Yours is filled in. Replace it if somebody else will own the account.">
          <input name="owner" required defaultValue={userId} className="control" />
        </Field>
        <label className="flex items-center gap-2.5"><input type="checkbox" name="demo" className="h-4 w-4 accent-[rgb(var(--accent))]" /> Demo account, which never contacts anyone</label>
        {(error || sectors.error) && <Notice tone="error">{error ?? sectors.error}</Notice>}
        <Button type="submit" tone="primary" busy={busy}>Add business</Button>
      </form>
    </>
  );
}
