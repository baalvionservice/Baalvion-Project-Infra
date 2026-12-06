'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useLoad } from '@/lib/useLoad';

interface Setting {
  name: string;
  label: string;
  kind: 'text' | 'secret' | 'url' | 'switch' | 'seconds' | 'lines' | 'region' | 'email' | 'phones';
  help: string | null;
  from: 'panel' | 'server' | 'none';
  updatedAt: string | null;
  value?: string;
  ends?: string;
}

interface Group {
  id: string;
  label: string;
  test: boolean;
  restart: boolean;
  fields: Setting[];
}

interface Keys {
  groups: Group[];
  calling: { enabled: boolean; ready: boolean; released: boolean; missing: string[] };
  emails: boolean;
}

const FROM = { panel: 'Entered here', server: 'From the server', none: 'Not set' };

function stateOf(field: Setting) {
  const where = FROM[field.from];
  if (field.kind !== 'secret' || field.from === 'none') return where;
  return field.ends ? `${where}, ends ${field.ends}` : `${where}, hidden`;
}

function Row({ field, busy, onRemove }: { field: Setting; busy: boolean; onRemove: () => void }) {
  const secret = field.kind === 'secret';
  const hint = [stateOf(field), field.help, secret && field.from !== 'none' ? 'Leave empty to keep it' : null].filter(Boolean).join(' · ');
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-1 basis-64">
        <Field label={field.label} hint={hint}>
          {field.kind === 'switch' ? (
            <select name={field.name} defaultValue={field.value ?? 'false'} className="control"><option value="false">Off</option><option value="true">On</option></select>
          ) : (
            <input
              name={field.name}
              type={secret ? 'password' : 'text'}
              autoComplete={secret ? 'new-password' : 'off'}
              spellCheck={false}
              defaultValue={secret ? '' : (field.value ?? '')}
              maxLength={500}
              className="control font-mono text-[13px]"
            />
          )}
        </Field>
      </div>
      {field.from === 'panel' && <Button busy={busy} className="sm:mt-[26px]" onClick={onRemove}>Remove</Button>}
    </div>
  );
}

function GroupForm({ group, onSaved }: { group: Group; onSaved: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [note, setNote] = useState<{ ok: boolean; message: string } | null>(null);

  const put = (changes: Record<string, string | null>) => run(async () => {
    await api('/platform/keys', { method: 'PUT', body: { changes } });
    await onSaved();
    setNote({ ok: true, message: 'Saved.' });
  });

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    // Only what was actually typed or changed is sent. An empty box leaves things as they are.
    const changes = Object.fromEntries(group.fields.flatMap((field) => {
      const typed = String(form.get(field.name) ?? '').trim();
      const before = field.kind === 'secret' ? '' : (field.value ?? (field.kind === 'switch' ? 'false' : ''));
      return typed && typed !== before ? [[field.name, typed] as const] : [];
    }));
    setNote(null);
    if (!Object.keys(changes).length) return setNote({ ok: false, message: 'Nothing was changed.' });
    void put(changes).then((ok) => ok && element.querySelectorAll<HTMLInputElement>('input[type=password]').forEach((i) => (i.value = '')));
  }

  const test = () => {
    setNote(null);
    void run(async () => setNote(await api<{ ok: boolean; message: string }>(`/platform/keys/test/${group.id}`, { method: 'POST' })));
  };

  return (
    <Panel title={group.label} note={group.restart ? 'Read when the service starts. After saving, ask for the service to be restarted.' : undefined}>
      <form key={group.fields.map((f) => `${f.from}:${f.value ?? f.ends ?? ''}`).join('|')} onSubmit={save} aria-label={group.label} className="space-y-4 p-5">
        {group.fields.map((field) => <Row key={field.name} field={field} busy={busy} onRemove={() => void put({ [field.name]: null })} />)}
        {error && <Notice tone="error">{error}</Notice>}
        {note && <Notice tone={note.ok ? 'info' : 'warn'}>{note.message}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" tone="primary" busy={busy}>Save</Button>
          {group.test && <Button busy={busy} onClick={test}>Test the connection</Button>}
        </div>
      </form>
    </Panel>
  );
}

export default function KeysPage() {
  const load = useCallback(() => api<Keys>('/platform/keys'), []);
  const { data, error, reload } = useLoad(load);
  return (
    <>
      <PageHeader title="Keys and switches" note="Accounts the product uses. Values are stored encrypted, and a secret is never shown again once saved." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          <Notice tone={data.calling.ready ? 'info' : 'warn'}>
            {data.calling.ready
              ? data.calling.released ? 'Agent calling is on for customers.' : 'Agent calling is on, for your test numbers only.'
              : data.calling.enabled ? `Agent calling is switched on but still needs: ${data.calling.missing.join(', ')}.` : 'Agent calling is off. No real call can be made.'}
            {` Emails about urgent messages are ${data.emails ? 'on' : 'off'}.`}
          </Notice>
          <div className="grid items-start gap-6 xl:grid-cols-2">
            {data.groups.map((group) => <GroupForm key={group.id} group={group} onSaved={reload} />)}
          </div>
          <Panel title="Kept on the server on purpose">
            <p className="px-5 py-4 text-[13px]">
              Releasing calls beyond your test numbers, and the providers’ own web addresses, cannot be changed from this page. Calling real customers is released
              only after real test calls, telecom registration and compliance checks have passed.
            </p>
          </Panel>
        </div>
      )}
    </>
  );
}
