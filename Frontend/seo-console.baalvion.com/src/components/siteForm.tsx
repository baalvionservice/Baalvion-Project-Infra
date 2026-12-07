'use client';

import { Button, Field, Notice } from './ui';
import { useMe } from './me';
import { api } from '@/lib/api';
import type { Site } from '@/lib/types';
import { useAction } from '@/lib/useLoad';

export function SiteForm({ site, onSaved }: { site?: Site; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const { isCompany } = useMe();
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    const body = {
      name: value('name'),
      ...(site ? {} : { url: value('url') }),
      ...(isCompany ? { gscProperty: value('gscProperty'), ga4PropertyId: value('ga4PropertyId') } : {}),
      ...(value('maxPages') ? { maxPages: Number(value('maxPages')) } : {}),
      auditEveryDays: value('auditEveryDays') ? Number(value('auditEveryDays')) : null,
    };
    void run(async () => {
      await api(site ? `/sites/${site.id}` : '/sites', { method: site ? 'PATCH' : 'POST', body });
      if (!site) element.reset();
      onSaved();
    });
  }
  return (
    <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
      <Field label="Name"><input name="name" required minLength={2} defaultValue={site?.name} className="control" /></Field>
      {!site && <Field label="Address"><input name="url" required placeholder="https://example.com" className="control" /></Field>}
      {isCompany && (
        <>
          <Field label="Search Console property" hint="sc-domain:example.com or https://example.com/"><input name="gscProperty" defaultValue={site?.gscProperty ?? ''} className="control" /></Field>
          <Field label="Analytics property ID" hint="The number under Admin, Property settings"><input name="ga4PropertyId" inputMode="numeric" defaultValue={site?.ga4PropertyId ?? ''} className="control" /></Field>
        </>
      )}
      <Field label="Pages per audit" hint={isCompany ? 'Up to 500' : 'Leave empty for your plan\'s default'}><input name="maxPages" type="number" min={1} max={500} defaultValue={site?.maxPages ?? ''} className="control" /></Field>
      <Field label="Audit every (days)" hint="Leave empty for manual only"><input name="auditEveryDays" type="number" min={1} max={90} defaultValue={site ? site.auditEveryDays ?? '' : 7} className="control" /></Field>
      {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
      <div className="sm:col-span-2"><Button type="submit" tone="primary" busy={busy}>{site ? 'Save changes' : 'Add website'}</Button></div>
    </form>
  );
}
