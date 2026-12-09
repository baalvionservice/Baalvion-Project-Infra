'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fetchData, sendData, type Me } from '@/lib/api';
import type { CompanyChannel, Person } from '@/lib/production';
import { toast } from './ui/feedback';
import { Alert, Badge, Empty, Loading, PageHeader } from './ui/kit';

const audience = (value: boolean | null) => (value === null ? 'Not set' : value ? 'Made for kids' : 'Not for kids');

export function CompanyChannels({ me }: { me: Me }) {
  const [rows, setRows] = useState<CompanyChannel[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [editing, setEditing] = useState<CompanyChannel | 'new' | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const canEdit = me.permissions.includes('production.approve');

  const load = useCallback(() => fetchData<CompanyChannel[]>('company-channels').then(setRows, () => setError('Could not load the channels.')), []);
  useEffect(() => {
    load();
    fetchData<Person[]>('productions/people').then(setPeople, () => setError('Could not load the team.'));
  }, [load]);

  async function save(body: object, done: string) {
    setSaving(true);
    try {
      if (editing === 'new') await sendData('POST', 'company-channels', body);
      else await sendData('PATCH', `company-channels/${editing!.id}`, body);
      setError('');
      setEditing(null);
      toast(done);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save(Object.fromEntries(new FormData(event.currentTarget)), 'Channel saved');
  }

  const current = editing && editing !== 'new' ? editing : null;

  return (
    <>
      <PageHeader title="Our channels" description="Channels the company owns. Creator channels are listed under Channels.">
        {canEdit && <button className="primary" onClick={() => setEditing('new')}>Add channel</button>}
      </PageHeader>
      {error && <Alert>{error}</Alert>}

      {editing && (
        <form key={current?.id ?? 'new'} className="tablecard" onSubmit={onSubmit}>
          <fieldset disabled={saving} className="form">
            <label>Channel name<input name="name" required minLength={2} maxLength={100} defaultValue={current?.name} autoFocus /></label>
            <label>Channel link<input type="url" name="url" placeholder="https://" defaultValue={current?.url ?? ''} /></label>
            <label>Language code<input name="language" maxLength={10} placeholder="en, hi" defaultValue={current?.language ?? ''} /></label>
            <label>
              Audience
              <select name="made_for_kids" defaultValue={current?.made_for_kids == null ? '' : String(current.made_for_kids)}>
                <option value="">Not set</option>
                <option value="false">Not made for kids</option>
                <option value="true">Made for kids</option>
              </select>
              <span className="muted">Changing this removes approvals for videos not yet scheduled.</span>
            </label>
            {(['owner', 'backup'] as const).map((role) => (
              <label key={role}>
                {role === 'owner' ? 'Owner' : 'Backup'}
                <select name={`${role}_staff_id`} defaultValue={current?.[`${role}_staff_id`] ?? ''}>
                  <option value="">Unassigned</option>
                  {current?.[`${role}_staff_id`] && !people.some((p) => p.id === current[`${role}_staff_id`]) && (
                    <option value={current[`${role}_staff_id`]!}>{current[`${role}_name`]} (no access)</option>
                  )}
                  {people.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                </select>
              </label>
            ))}
            <div className="wide">
              <button className="primary">Save</button> <button type="button" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </fieldset>
        </form>
      )}

      {rows && rows.length > 0 && (
        <div className="tiles">
          {([
            ['Channels', rows.length, false],
            ['Active', rows.filter((r) => r.active).length, false],
            ['Without an owner', rows.filter((r) => r.active && !r.owner_staff_id).length, true],
            ['Without a backup', rows.filter((r) => r.active && !r.backup_staff_id).length, true],
            ['Audience not set', rows.filter((r) => r.active && r.made_for_kids === null).length, true],
          ] as const).map(([name, value, warns]) => (
            <div key={name} className={warns && value > 0 ? 'attention' : undefined}><span>{name}</span><b>{value}</b></div>
          ))}
        </div>
      )}

      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="network" title="No company channels yet">Add each channel the company owns.</Empty>}
      {rows && rows.length > 0 && (
        <div className="tablecard">
          <table>
            <thead><tr><th>Channel</th><th>Audience</th><th>Owner</th><th>Backup</th><th>Status</th>{canEdit && <th />}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.name}</a> : r.name}</td>
                  <td>{audience(r.made_for_kids)}</td>
                  <td>{r.owner_name ?? '—'}</td>
                  <td>{r.backup_name ?? '—'}</td>
                  <td><Badge value={r.active ? 'active' : 'paused'} /></td>
                  {canEdit && (
                    <td>
                      <button className="link" onClick={() => setEditing(r)}>Edit</button>{' '}
                      <button
                        className="link"
                        disabled={saving}
                        onClick={async () => {
                          setSaving(true);
                          try {
                            await sendData('PATCH', `company-channels/${r.id}`, { active: !r.active });
                            toast(r.active ? 'Channel paused' : 'Channel resumed');
                            await load();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Could not save');
                          } finally {
                            setSaving(false);
                          }
                        }}
                      >
                        {r.active ? 'Pause' : 'Resume'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
