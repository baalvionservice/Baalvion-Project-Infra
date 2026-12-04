'use client';

import { useCallback, useState } from 'react';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fromClock, toClock } from '@/lib/text';
import type { Member, Project } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function ContactRules() {
  const { workspace, base, reload } = useWorkspace();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const locked = workspace.role !== 'owner';

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaved(false);
    void run(async () => {
      await api(`${base}/settings`, {
        method: 'PATCH',
        body: {
          timezone: String(form.get('timezone')).trim(),
          contactStartMinute: fromClock(String(form.get('start'))),
          contactEndMinute: fromClock(String(form.get('end'))),
          contactDays: form.getAll('days').map(Number),
          maxAttempts: Number(form.get('maxAttempts')),
          retryBaseMinutes: Number(form.get('retryBaseMinutes')),
        },
      });
      await reload();
      setSaved(true);
    });
  }

  return (
    <Panel title="Calling hours and retries">
      <form onSubmit={submit} className="p-4">
        <fieldset disabled={locked} className="grid gap-4 sm:grid-cols-3">
          <Field label="Opens" hint="Not before 09:00"><input name="start" type="time" required min="09:00" max="20:00" defaultValue={toClock(workspace.contactStartMinute)} className="control" /></Field>
          <Field label="Closes" hint="Not after 21:00"><input name="end" type="time" required min="10:00" max="21:00" defaultValue={toClock(workspace.contactEndMinute)} className="control" /></Field>
          <Field label="Time zone"><input name="timezone" required defaultValue={workspace.timezone} className="control" /></Field>
          <div className="sm:col-span-3">
            <span className="mb-1 block text-[13px] font-medium text-ink">Days</span>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {DAYS.map((day, i) => (
                <label key={day} className="flex items-center gap-1.5"><input type="checkbox" name="days" value={i} defaultChecked={workspace.contactDays.includes(i)} />{day}</label>
              ))}
            </div>
          </div>
          <Field label="Attempts per lead"><input name="maxAttempts" type="number" required min={1} max={10} defaultValue={workspace.maxAttempts} className="control" /></Field>
          <Field label="First retry after (minutes)" hint="The wait doubles each time"><input name="retryBaseMinutes" type="number" required min={15} max={1440} defaultValue={workspace.retryBaseMinutes} className="control" /></Field>
        </fieldset>
        <p className="mt-4 text-[13px] text-muted">Confirm your calling hours against the rules that apply to your business before contacting anyone.</p>
        {locked ? <p className="mt-3 text-muted">Only the owner can change these.</p> : <Button type="submit" tone="primary" busy={busy} className="mt-3">Save</Button>}
        {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
        {saved && <div className="mt-3"><Notice>Saved.</Notice></div>}
      </form>
    </Panel>
  );
}

function Team() {
  const { base } = useWorkspace();
  const load = useCallback(() => api<Member[]>(`${base}/members`), [base]);
  const { data, error, reload } = useLoad(load);
  const action = useAction();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void action.run(async () => {
      await api(`${base}/members`, { method: 'PUT', body: { userId: String(form.get('userId')).trim(), role: form.get('role') } });
      element.reset();
      await reload();
    });
  }

  return (
    <Panel title="Team">
      {data && (
        <ul>
          {data.map((m) => (
            <li key={m.userId} className="flex justify-between gap-4 border-b border-line px-4 py-2.5">
              <span className="break-all font-mono text-[13px]">{m.userId}</span><span className="capitalize">{m.role}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="grid items-end gap-3 p-4 sm:grid-cols-[1fr_9rem_auto]">
        <Field label="Account ID" hint="Shown to them after they sign in"><input name="userId" required maxLength={128} className="control font-mono" /></Field>
        <Field label="Role"><select name="role" defaultValue="sales" className="control"><option value="sales">Sales</option><option value="manager">Manager</option><option value="owner">Owner</option></select></Field>
        <Button type="submit" busy={action.busy} className="sm:mb-[22px]">Add or change</Button>
      </form>
      {(error || action.error) && <div className="px-4 pb-4"><Notice tone="error">{error ?? action.error}</Notice></div>}
    </Panel>
  );
}

function Projects() {
  const { base } = useWorkspace();
  const load = useCallback(() => api<Project[]>(`${base}/projects`), [base]);
  const { data, error } = useLoad(load);
  return (
    <Panel title="Projects">
      {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
      {data && data.length === 0 && <p className="p-4 text-muted">No projects yet. Add one while importing.</p>}
      <ul>{data?.map((p) => <li key={p.id} className="border-b border-line px-4 py-2.5 last:border-b-0">{p.name}</li>)}</ul>
    </Panel>
  );
}

export default function Settings() {
  const { workspace } = useWorkspace();
  const { userId } = useAuth();
  return (
    <>
      <PageHeader title="Settings" note={<>Your account ID: <span className="break-all font-mono">{userId}</span></>} />
      <div className="space-y-6">
        <ContactRules />
        {workspace.role === 'owner' && <Team />}
        <Projects />
      </div>
    </>
  );
}
