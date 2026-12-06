'use client';

import { Button, Field, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { CONFIGURATION_LABEL, CONFIGURATIONS, CURRENCIES, plain, type Home } from '@/lib/property';
import { useAction } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const read = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const figure = (form: FormData, name: string) => read(form, name).replace(/[,\s]/g, '') || null;

export function HomeForm({ projectId, home, onSaved, onClose }: { projectId: string; home?: Home; onSaved: () => Promise<void>; onClose: () => void }) {
  const { base } = useWorkspace();
  const { busy, error, run } = useAction();

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      code: read(form, 'code'), configuration: read(form, 'configuration'), areaSqft: figure(form, 'areaSqft'),
      price: figure(form, 'price'), currency: read(form, 'currency'), floor: read(form, 'floor'), note: read(form, 'note'),
    };
    void run(async () => {
      await api(home ? `${base}/property/homes/${home.id}` : `${base}/property/projects/${projectId}/homes`, { method: home ? 'PUT' : 'POST', body });
      await onSaved();
      onClose();
    });
  }

  return (
    <form onSubmit={save} aria-label={home ? `Change home ${home.code}` : 'Add a home'} className="grid gap-3 bg-ground/60 p-4 sm:grid-cols-3">
      <Field label="Unit number"><input name="code" required maxLength={60} defaultValue={home?.code} autoFocus className="control" /></Field>
      <Field label="Type">
        <select name="configuration" defaultValue={home?.configuration ?? '2bhk'} className="control">
          {CONFIGURATIONS.map((c) => <option key={c} value={c}>{CONFIGURATION_LABEL[c]}</option>)}
        </select>
      </Field>
      <Field label="Area in sq ft"><input name="areaSqft" inputMode="decimal" defaultValue={plain(home?.areaSqft ?? null)} className="control" /></Field>
      <Field label="Price" hint="The full number, such as 4800000"><input name="price" inputMode="decimal" defaultValue={plain(home?.price ?? null)} className="control" /></Field>
      <Field label="Currency">
        <select name="currency" defaultValue={home?.currency ?? 'INR'} className="control">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
      </Field>
      <Field label="Floor, tower or wing"><input name="floor" maxLength={40} defaultValue={home?.floor} className="control" /></Field>
      <div className="sm:col-span-3"><Field label="Note" hint="The assistant may read this to a caller once the home is approved"><input name="note" maxLength={300} defaultValue={home?.note} className="control" /></Field></div>
      {error && <div className="sm:col-span-3"><Notice tone="error">{error}</Notice></div>}
      <div className="flex gap-2 sm:col-span-3">
        <Button type="submit" tone="primary" busy={busy}>{home ? 'Save changes' : 'Add home'}</Button>
        <Button onClick={onClose}>Close</Button>
      </div>
    </form>
  );
}
