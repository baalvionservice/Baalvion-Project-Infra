'use client';

import { useCallback, useState } from 'react';
import { InviteLink } from '@/components/inviteLink';
import { UrgentEmails } from '@/components/urgentEmails';
import { UsageFacts } from '@/components/usage';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { DAYS, formatDate, fromClock, toClock } from '@/lib/text';
import type { AccountUsage, Member, NewInvite, PendingInvite, Project, Role } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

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

const ROLES: [Role, string][] = [['sales', 'Sales'], ['manager', 'Manager'], ['owner', 'Owner']];
const roleOptions = ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>);

function Invitations() {
  const { base } = useWorkspace();
  const load = useCallback(() => api<PendingInvite[]>(`${base}/invitations`), [base]);
  const { data, error, reload } = useLoad(load);
  const action = useAction();
  const [made, setMade] = useState<NewInvite | null>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const role = new FormData(event.currentTarget).get('role');
    setMade(null);
    void action.run(async () => {
      setMade(await api<NewInvite>(`${base}/invitations`, { method: 'POST', body: { role } }));
      await reload();
    });
  }

  const cancel = (id: string) => action.run(async () => {
    await api(`${base}/invitations/${id}/revoke`, { method: 'POST' });
    if (made?.id === id) setMade(null);
    await reload();
  });

  return (
    <Panel title="Invite a colleague">
      <form onSubmit={submit} className="grid items-end gap-3 p-4 sm:grid-cols-[12rem_auto] sm:justify-start">
        <Field label="Role"><select name="role" defaultValue="sales" className="control">{roleOptions}</select></Field>
        <Button type="submit" tone="primary" busy={action.busy}>Make invitation link</Button>
      </form>
      {made && <div className="px-4 pb-4"><InviteLink invite={made} who="your colleague" /></div>}
      {data && data.length > 0 && (
        <ul className="border-t border-line">
          {data.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
              <span><span className="capitalize">{i.role}</span> link <span className="text-[13px] text-muted">until {formatDate(i.expiresAt)}</span></span>
              <Button busy={action.busy} onClick={() => void cancel(i.id)}>Cancel link</Button>
            </li>
          ))}
        </ul>
      )}
      {(error || action.error) && <div className="px-4 pb-4"><Notice tone="error">{error ?? action.error}</Notice></div>}
    </Panel>
  );
}

const roleGuide = (property: boolean) => [
  { role: 'Owner', can: 'Everything: invite and remove people, change roles and calling hours, and everything a manager can do.', cannot: 'Nothing is held back.' },
  { role: 'Manager', can: `${property ? 'Homes and prices, approvals, ' : ''}campaigns, lead sources, imports, bookings and reports, as well as everything sales staff can do.`, cannot: 'Invite people, change roles or change calling hours.' },
  { role: 'Sales', can: `Buyers and leads, calls, notes, handovers, ${property ? 'site visits, holds, ' : 'appointments, '}messages and the daily report.`, cannot: `${property ? 'Prices and approvals, ' : ''}campaigns, lead sources, imports or settings.` },
];

function SignInLink() {
  const { workspace } = useWorkspace();
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/login?b=${workspace.id}`;
  const copy = () => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }, () => setCopied(false));
  };
  return (
    <Panel title="Your team’s sign-in link" note={`Opens a sign-in page with the name ${workspace.name}. Anyone still needs their own account and an invitation.`}>
      <div className="flex flex-wrap gap-2 p-4">
        <input readOnly aria-label="Sign-in link" value={link} onFocus={(e) => e.target.select()} className="control min-w-0 flex-1 font-mono text-[13px]" />
        <Button onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
      </div>
    </Panel>
  );
}

function RoleGuide() {
  const { workspace } = useWorkspace();
  return (
    <Panel title="What each role can do" note="Pick the smallest role that lets a person do their work">
      <ul className="divide-y divide-line">
        {roleGuide(workspace.industry === 'real_estate').map((r) => (
          <li key={r.role} className="px-5 py-3.5">
            <p className="name">{r.role}</p>
            <p>{r.can}</p>
            <p className="text-[13px] text-muted">Cannot: {r.cannot}</p>
          </li>
        ))}
      </ul>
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
              <span className="min-w-0">
                {m.name && <span className="block text-ink">{m.name}</span>}
                <span className="break-all font-mono text-[13px] text-muted">{m.userId}</span>
              </span>
              <span className="capitalize">{m.role}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="grid items-end gap-3 p-4 sm:grid-cols-[1fr_9rem_auto]">
        <Field label="Change a role" hint="Paste the account ID shown above"><input name="userId" required maxLength={128} className="control font-mono" /></Field>
        <Field label="Role"><select name="role" defaultValue="sales" className="control">{roleOptions}</select></Field>
        <Button type="submit" busy={action.busy} className="sm:mb-[22px]">Change role</Button>
      </form>
      {(error || action.error) && <div className="px-4 pb-4"><Notice tone="error">{error ?? action.error}</Notice></div>}
    </Panel>
  );
}

function YourPlan() {
  const { base } = useWorkspace();
  // Wrapped, because "no plan" is an answer and must not look like still loading.
  const load = useCallback(async () => ({ usage: await api<AccountUsage | null>(`${base}/plan`) }), [base]);
  const { data, error } = useLoad(load);
  return (
    <Panel title="Your plan">
      {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
      {data && (data.usage ? <UsageFacts usage={data.usage} /> : <p className="p-4 text-muted">No plan yet. Ask Baalvion to set one up.</p>)}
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
        {workspace.role === 'owner' && <UrgentEmails />}
        <ContactRules />
        {workspace.role === 'owner' && !workspace.isDemo && <YourPlan />}
        {workspace.role === 'owner' && !workspace.isDemo && <SignInLink />}
        {workspace.role === 'owner' && !workspace.isDemo && <Invitations />}
        {workspace.role === 'owner' && !workspace.isDemo && <RoleGuide />}
        {workspace.role === 'owner' && <Team />}
        <Projects />
      </div>
    </>
  );
}
