'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { addStaff, listRoles, listStaff, updateStaff, type Role, type StaffMember } from '@/lib/api';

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
    if (saved) form.reset();
  }

  return (
    <>
      <div className="title"><h1>Team and roles</h1></div>
      <p className="muted">A new person signs in here once, copies the account ID shown, and sends it to you.</p>
      <form onSubmit={onAdd} className="card row">
        <input name="user_id" aria-label="Account ID" placeholder="Account ID" required maxLength={64} />
        <input name="display_name" aria-label="Name" placeholder="Name" required minLength={2} maxLength={120} />
        <select name="role" aria-label="Role" required defaultValue="">
          <option value="" disabled>Choose a role</option>
          {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <button className="primary">Add</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      {staff?.length === 0 && <p className="muted">No team members yet.</p>}
      {staff && staff.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Name</th><th>Account ID</th><th>Role</th><th>Access</th></tr>
            </thead>
            <tbody>
              {staff.map((member) => (
                <tr key={member.id}>
                  <td>{member.display_name}</td>
                  <td>{member.user_id}</td>
                  <td>
                    <select aria-label={`Role of ${member.display_name}`} value={member.role} onChange={(e) => run(() => updateStaff(member.id, { role: e.target.value }))}>
                      {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </td>
                  <td>
                    <button onClick={() => run(() => updateStaff(member.id, { active: !member.active }))}>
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
