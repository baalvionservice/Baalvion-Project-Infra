'use client';

import { useCallback, useState } from 'react';
import { EmailSettings } from '@/components/emailSettings';
import { Loading } from '@/components/gate';
import { useMe } from '@/components/me';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { BASE_PATH } from '@/lib/session';
import { date } from '@/lib/text';
import type { Role, Team } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const ROLES: Role[] = ['admin', 'member', 'viewer'];

export default function TeamPage() {
  const me = useMe();
  const { data, error, reload } = useLoad(useCallback(() => api<Team>('/team'), []));
  const action = useAction();
  const [link, setLink] = useState('');
  const change = (path: string, method: string, body?: object) => void action.run(async () => { await api(path, { method, body }); await reload(); });

  function invite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void action.run(async () => {
      const result = await api<{ token: string }>('/team/invitations', { method: 'POST', body: { email: form.get('email'), role: form.get('role') } });
      // After the #, so the token never reaches a server log.
      setLink(`${window.location.origin}${BASE_PATH}/join#${result.token}`);
      element.reset();
      await reload();
    });
  }

  return (
    <>
      <PageHeader title="Team" note="Everyone here sees all websites. Admins manage sites and people, members work on issues, viewers only read." />
      <div className="space-y-6">
        <EmailSettings />
        {(error || action.error) && <Notice tone="error">{error ?? action.error}</Notice>}
        {me.isAdmin && (
          <Panel title="Invite someone" note="You get a link to send them. It works once, for seven days, and only for that email address.">
            <form onSubmit={invite} className="flex flex-wrap items-end gap-4 p-5">
              <Field label="Email"><input name="email" type="email" required className="control" /></Field>
              <Field label="Role"><select name="role" defaultValue="member" className="control">{ROLES.map((r) => <option key={r}>{r}</option>)}</select></Field>
              <Button type="submit" tone="primary" busy={action.busy}>Create link</Button>
            </form>
            {link && <div className="border-t border-line p-5"><Field label="Copy this now. It is not shown again."><input readOnly value={link} onFocus={(e) => e.target.select()} className="control" /></Field></div>}
          </Panel>
        )}
        {!data ? <Loading /> : (
          <div className="panel overflow-x-auto">
            <table className="sheet">
              <thead><tr><th>Person</th><th>Role</th><th>Joined</th><th>Access</th></tr></thead>
              <tbody>
                {data.members.map((m) => {
                  const editable = me.isAdmin && m.userId !== me.userId;
                  return (
                    <tr key={m.userId}>
                      <td>{m.email}</td>
                      <td>{editable ? <select aria-label={`Role of ${m.email}`} className="control w-auto" value={m.role} onChange={(e) => change(`/team/members/${m.userId}`, 'PATCH', { role: e.target.value })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select> : m.role}</td>
                      <td>{date(m.joinedAt)}</td>
                      <td>{editable ? <Button tone={m.active ? 'danger' : 'plain'} onClick={() => change(`/team/members/${m.userId}`, 'PATCH', { active: !m.active })}>{m.active ? 'Switch off' : 'Switch on'}</Button> : m.active ? 'On' : 'Off'}</td>
                    </tr>
                  );
                })}
                {data.invitations.map((v) => (
                  <tr key={v.id}>
                    <td>{v.email}<span className="block text-[12.5px] text-muted">Invited, not yet joined</span></td>
                    <td>{v.role}</td>
                    <td>Expires {date(v.expiresAt)}</td>
                    <td><Button onClick={() => change(`/team/invitations/${v.id}`, 'DELETE')}>Cancel</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
