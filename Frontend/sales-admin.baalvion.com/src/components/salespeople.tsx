'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { InviteLink } from '@/components/inviteLink';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate, splitAreas } from '@/lib/text';
import type { NewInvite, SalesTeam } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

function Invite({ onInvited, site }: { onInvited: () => Promise<void>; site: string }) {
  const { busy, error, run } = useAction();
  const [made, setMade] = useState<{ invite: NewInvite; name: string } | null>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const name = String(form.get('name')).trim();
    setMade(null);
    void run(async () => {
      const invite = await api<NewInvite>('/platform/sales/invitations', {
        method: 'POST', body: { name, areas: splitAreas(String(form.get('areas'))) },
      });
      setMade({ invite, name });
      element.reset();
      await onInvited();
    });
  }

  return (
    <Panel title="Invite a salesperson">
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Name"><input name="name" required minLength={2} maxLength={120} className="control" /></Field>
        <Field label="Areas" hint="Separate with commas"><input name="areas" required maxLength={500} className="control" /></Field>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <div className="sm:col-span-2"><Button type="submit" tone="primary" busy={busy}>Make invitation link</Button></div>
        {made && <div className="sm:col-span-2"><InviteLink invite={made.invite} who={made.name} site={site} /></div>}
      </form>
    </Panel>
  );
}

function Person({ person, onChanged }: { person: SalesTeam['people'][number]; onChanged: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [confirming, setConfirming] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const areas = splitAreas(String(new FormData(event.currentTarget).get('areas')));
    void run(async () => {
      await api(`/platform/sales/people/${encodeURIComponent(person.userId)}/areas`, { method: 'PUT', body: { areas } });
      await onChanged();
    });
  }

  const remove = () => run(async () => {
    await api(`/platform/sales/people/${encodeURIComponent(person.userId)}/remove`, { method: 'POST' });
    await onChanged();
  });

  return (
    <li className="border-b border-line px-5 py-4 last:border-b-0">
      <div className="flex flex-wrap justify-between gap-3">
        <h3 className="font-semibold">{person.name}</h3>
        <p className="font-mono text-[13px] text-muted">{person.businesses} businesses · {person.joined} joined</p>
      </div>
      <form onSubmit={submit} className="mt-2 flex flex-wrap gap-2">
        <input key={person.areas.join()} name="areas" aria-label={`Areas for ${person.name}`} required defaultValue={person.areas.join(', ')} className="control min-w-0 flex-1" />
        <Button type="submit" busy={busy}>Save areas</Button>
        {confirming ? (
          <Button tone="danger" busy={busy} onClick={() => void remove()}>Confirm removal</Button>
        ) : (
          <Button tone="danger" onClick={() => setConfirming(true)}>Remove</Button>
        )}
      </form>
      {confirming && <p className="mt-2 text-[13px] text-muted">Their sign-up links stop working. Their businesses stay on the list for someone else.</p>}
      {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
    </li>
  );
}

export function Salespeople({ site }: { site: string }) {
  const load = useCallback(() => api<SalesTeam>('/platform/sales'), []);
  const { data, error, reload } = useLoad(load);
  const action = useAction();

  const cancel = (id: string) => action.run(async () => {
    await api(`/platform/sales/invitations/${id}/revoke`, { method: 'POST' });
    await reload();
  });

  return (
    <>
      <PageHeader title="Salespeople" note="The people who visit businesses, and the areas they cover." />
      {(error || action.error) && <Notice tone="error">{error ?? action.error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-6">
          <Panel title="Team">
            {data.people.length === 0 && <p className="p-5 text-muted">Nobody yet.</p>}
            <ul>{data.people.map((p) => <Person key={p.userId} person={p} onChanged={reload} />)}</ul>
          </Panel>
          {data.invitations.length > 0 && (
            <Panel title="Waiting to accept">
              <ul>
                {data.invitations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-b-0">
                    <span>{i.name} · {i.areas?.join(', ')} <span className="text-[13px] text-muted">until {formatDate(i.expiresAt)}</span></span>
                    <Button busy={action.busy} onClick={() => void cancel(i.id)}>Cancel link</Button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Invite onInvited={reload} site={site} />
        </div>
      )}
    </>
  );
}
