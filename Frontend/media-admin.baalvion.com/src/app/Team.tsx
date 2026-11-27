'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { addStaff, listRoles, listStaff, updateStaff, type Role, type StaffMember } from '@/lib/api';
import { confirmAction, toast } from './ui/feedback';
import { Alert, Avatar, Badge, Empty, Loading, PageHeader } from './ui/kit';

export function Team() {
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [error, setError] = useState('');

  const run = useCallback(async (action?: () => Promise<unknown>) => {
    try {
      await action?.();
      const [members, available] = await Promise.all([listStaff(), listRoles()]);
      setStaff(members);
      setRoles(available);
      setError('');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      return false;
    }
  }, []);

  useEffect(() => {
    run();
  }, [run]);

  async function onAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const saved = await run(() =>
      addStaff({ user_id: String(data.get('user_id')), display_name: String(data.get('display_name')), role: String(data.get('role')) }),
    );
    if (saved) {
      form.reset();
      toast('Team member added');
    }
  }

  async function toggleAccess(member: StaffMember) {
    if (member.active && !(await confirmAction(`Remove access for ${member.display_name}?`, 'Remove access'))) return;
    if (await run(() => updateStaff(member.id, { active: !member.active }))) toast(member.active ? 'Access removed' : 'Access restored');
  }

  return (
    <>
      <PageHeader title="Team and roles" description="A new person signs in here once, copies the account ID shown, and sends it to you." />
      <form onSubmit={onAdd} className="card section inlineform">
        <input name="user_id" aria-label="Account ID" placeholder="Account ID" required maxLength={64} />
        <input name="display_name" aria-label="Name" placeholder="Name" required minLength={2} maxLength={120} />
        <select name="role" aria-label="Role" required defaultValue="">
          <option value="" disabled>Choose a role</option>
          {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <button className="primary">Add</button>
      </form>
      {error && <Alert>{error}</Alert>}
      {!staff && !error && <Loading rows={3} />}
      {staff?.length === 0 && <Empty icon="team" title="No team members yet" />}
      {staff && staff.length > 0 && (
        <div className="tablecard">
          <table>
            <thead>
              <tr><th>Name</th><th>Account ID</th><th>Role</th><th>Status</th><th>Access</th></tr>
            </thead>
            <tbody>
              {staff.map((member) => (
                <tr key={member.id}>
                  <td><span className="actions"><Avatar name={member.display_name} />{member.display_name}</span></td>
                  <td>{member.user_id}</td>
                  <td>
                    <select aria-label={`Role of ${member.display_name}`} value={member.role} onChange={(e) => run(() => updateStaff(member.id, { role: e.target.value }))}>
                      {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </td>
                  <td><Badge value={member.active ? 'active' : 'blocked'} /></td>
                  <td>
                    <button className={member.active ? 'danger' : undefined} onClick={() => toggleAccess(member)}>
                      {member.active ? 'Remove access' : 'Restore access'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
