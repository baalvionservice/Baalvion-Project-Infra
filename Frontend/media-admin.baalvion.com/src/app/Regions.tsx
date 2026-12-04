'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fetchData, removeData, sendData, type Me } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { Pager, usePaged } from '@/lib/usePaged';
import { confirmAction, toast } from './ui/feedback';
import { Alert, Badge, Empty, Loading, PageHeader, RefreshButton, SearchField } from './ui/kit';

interface Team { id: number; name: string; countries: string[]; members: string[]; creators: number }
interface Staff { user_id: string; display_name: string; role: string }
interface Teams { teams: Team[]; creators_without_team: number; mine: number[]; staff: Staff[] }

const regionNames = (() => { try { return new Intl.DisplayNames(undefined, { type: 'region' }); } catch { return null; } })();
const countryName = (code: string) => regionNames?.of(code) ?? code;
/** "br, MX; in" -> ["BR", "MX", "IN"] */
const parseCountries = (text: string) => [...new Set(text.toUpperCase().split(/[^A-Z]+/).filter((c) => c.length === 2))];

export function RegionalTeams({ me }: { me: Me }) {
  const [data, setData] = useState<Teams | null>(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const canManage = me.permissions.includes('region.manage');

  const run = useCallback(async (change?: () => Promise<unknown>, done?: string) => {
    try {
      await change?.();
      setData(await fetchData<Teams>('teams'));
      setError('');
      if (done) toast(done);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      return false;
    }
  }, []);
  useEffect(() => { run(); }, [run]);

  const name = (userId: string) => data?.staff.find((s) => s.user_id === userId)?.display_name ?? userId;

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    if (await run(() => sendData('POST', 'teams', { name: String(values.get('name')), countries: parseCountries(String(values.get('countries'))) }), 'Team created')) {
      form.reset();
      setDraft('');
    }
  }

  // One team's countries being edited in place: its id and the text typed so far.
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null);
  async function saveCountries() {
    if (!editing) return;
    if (await run(() => sendData('PATCH', `teams/${editing.id}`, { countries: parseCountries(editing.text) }), 'Countries saved')) setEditing(null);
  }

  return (
    <>
      <PageHeader title="Regional teams" description="Each team looks after the creators from its countries. A country belongs to one team only.">
        <RefreshButton onClick={() => run()} />
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data && !error && <Loading />}
      {data && data.creators_without_team > 0 && (
        <Alert tone="warn">{data.creators_without_team.toLocaleString()} creators are from countries no team covers yet. Open Creators and choose “No team yet” to see them.</Alert>
      )}
      {data?.teams.length === 0 && <Empty icon="team" title="No regional teams yet">{canManage ? 'Create the first one below.' : 'Ask an operations head to create them.'}</Empty>}

      {data && data.teams.length > 0 && (
        <div className="card section">
          <table className="table">
            <thead><tr><th>Team</th><th>Countries</th><th>Creators</th><th>Members</th>{canManage && <th>Actions</th>}</tr></thead>
            <tbody>
              {data.teams.map((team) => (
                <tr key={team.id}>
                  <td><b>{team.name}</b>{data.mine.includes(team.id) && <> <Badge value="your team" /></>}</td>
                  <td>
                    {editing?.id === team.id ? (
                      <>
                        <input aria-label={`Countries for ${team.name}`} value={editing.text} onChange={(e) => setEditing({ id: team.id, text: e.target.value })} placeholder="BR, MX" autoFocus />
                        <p className="muted">{parseCountries(editing.text).map(countryName).join(', ') || 'No country codes recognised yet'}</p>
                      </>
                    ) : (team.countries.map(countryName).join(', ') || '—')}
                  </td>
                  <td>{team.creators.toLocaleString()}</td>
                  <td>
                    {team.members.map((m) => (
                      <span key={m} className="chip">
                        {name(m)}
                        {canManage && <button type="button" aria-label={`Remove ${name(m)}`} onClick={async () => { if (await confirmAction(`Remove ${name(m)} from ${team.name}?`, 'Remove')) run(() => removeData(`teams/${team.id}/members/${encodeURIComponent(m)}`), 'Removed'); }}>×</button>}
                      </span>
                    ))}
                    {canManage && (
                      <select aria-label={`Add a member to ${team.name}`} value="" onChange={(e) => e.target.value && run(() => sendData('POST', `teams/${team.id}/members`, { user_id: e.target.value }), 'Member added')}>
                        <option value="">Add member…</option>
                        {data.staff.filter((s) => !team.members.includes(s.user_id)).map((s) => <option key={s.user_id} value={s.user_id}>{s.display_name} ({s.role.replaceAll('_', ' ')})</option>)}
                      </select>
                    )}
                  </td>
                  {canManage && (
                    <td className="actions">
                      {editing?.id === team.id ? (
                        <>
                          <button type="button" className="primary" onClick={saveCountries}>Save</button>
                          <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                        </>
                      ) : (
                        <button type="button" onClick={() => setEditing({ id: team.id, text: team.countries.join(', ') })}>Change countries</button>
                      )}
                      <button type="button" onClick={async () => { if (await confirmAction(`Delete ${team.name}? Its creators will have no team.`, 'Delete')) run(() => removeData(`teams/${team.id}`), 'Team deleted'); }}>Delete</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canManage && (
        <form onSubmit={onCreate} className="card form">
          <h2 className="wide">New regional team</h2>
          <label>Name<input name="name" required minLength={2} maxLength={80} placeholder="Latin America" /></label>
          <label>
            Countries (two-letter codes)
            <input name="countries" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="BR, MX, AR, CO" />
          </label>
          {draft && <p className="wide muted">{parseCountries(draft).map(countryName).join(', ') || 'No country codes recognised yet'}</p>}
          <div className="wide actions"><button className="primary">Create team</button></div>
        </form>
      )}
    </>
  );
}

interface Announcement {
  id: number; subject: string; body: string; send_email: boolean; statuses: string[]; countries: string[]; relationship: string | null;
  team_id: number | null; status: string; created_by: string; edited_by: string | null; approved_by: string | null; sent_at: string | null; audience_count: number | null; emails_queued: number | null;
}
const STATUSES = ['applied', 'screening', 'approved', 'onboarding', 'active', 'paused', 'offboarding'];

export function Announcements({ me, focus }: { me: Me; focus?: Focus }) {
  const { rows, total, page, setPage, search, setSearch, error, setError, run } = usePaged<Announcement>('announcements', focus?.q);
  const [teams, setTeams] = useState<Team[]>([]);
  const [writing, setWriting] = useState(false);
  const [preview, setPreview] = useState<Record<number, string>>({});
  const canWrite = me.permissions.includes('announcement.write');
  const canSend = me.permissions.includes('announcement.send');
  const myId = String(me.user_id);

  useEffect(() => { fetchData<Teams>('teams').then((d) => setTeams(d.teams), () => setTeams([])); }, []);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const v = new FormData(form);
    const body = {
      subject: String(v.get('subject')), body: String(v.get('body')), send_email: v.get('send_email') === 'on',
      statuses: v.getAll('statuses').map(String), countries: parseCountries(String(v.get('countries') ?? '')),
      relationship: String(v.get('relationship') ?? ''), team_id: String(v.get('team_id') ?? ''),
    };
    if (await run(() => sendData('POST', 'announcements', body))) { form.reset(); setWriting(false); toast('Saved as a draft. Someone else must approve sending.'); }
  }

  async function check(a: Announcement) {
    try {
      const p = await fetchData<{ creators: number; emails: number; email_sending_on: boolean }>(`announcements/${a.id}/preview`);
      setPreview((cur) => ({ ...cur, [a.id]: `Reaches ${p.creators.toLocaleString()} creators${a.send_email ? `; ${p.emails.toLocaleString()} emails${p.email_sending_on ? '' : ' (email sending is off: recorded, not sent)'}` : ''}` }));
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not check'); }
  }

  async function send(a: Announcement) {
    if (!(await confirmAction(`Send “${a.subject}” now? This cannot be undone.`, 'Send'))) return;
    await run(async () => {
      const sent = await sendData<Announcement>('POST', `announcements/${a.id}/send`, {});
      toast(`Sent to ${sent.audience_count?.toLocaleString()} creators${sent.send_email ? `, ${sent.emails_queued?.toLocaleString()} emails` : ''}`);
    });
  }

  const teamName = (id: number | null) => teams.find((t) => t.id === id)?.name;
  const audience = (a: Announcement) => [
    a.statuses.join(', '),
    teamName(a.team_id) ? `team ${teamName(a.team_id)}` : '',
    a.countries.length ? a.countries.map(countryName).join(', ') : a.team_id ? '' : 'all countries',
    a.relationship ?? '',
  ].filter(Boolean).join(' · ');

  return (
    <>
      <PageHeader title="Announcements" description="One message to many creators. It shows in each creator's studio and can also be emailed. One person writes it; another approves sending.">
        {canWrite && <button className="primary" onClick={() => setWriting(!writing)}>{writing ? 'Close' : 'Write announcement'}</button>}
        <RefreshButton onClick={() => run()} />
      </PageHeader>

      {writing && (
        <form onSubmit={onCreate} className="card form">
          <label className="wide">Subject<input name="subject" required minLength={5} maxLength={160} /></label>
          <label className="wide">Message<textarea name="body" required minLength={10} maxLength={5000} rows={6} /></label>
          <fieldset className="wide">
            <legend>Creators with status</legend>
            {STATUSES.map((s) => <label key={s} className="check"><input type="checkbox" name="statuses" value={s} defaultChecked={s === 'active'} /> {s}</label>)}
          </fieldset>
          <label>
            Regional team
            <select name="team_id" defaultValue=""><option value="">Any team</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          </label>
          <label>Countries (empty = all)<input name="countries" placeholder="IN, BR" /></label>
          <label>
            Relationship
            <select name="relationship" defaultValue=""><option value="">All</option><option value="managed">Managed by us</option><option value="independent">Independent</option></select>
          </label>
          <label className="check"><input type="checkbox" name="send_email" /> Also email it (creators who turned announcement emails off are skipped)</label>
          <div className="wide actions"><button className="primary">Save draft</button></div>
        </form>
      )}

      <div className="toolbar"><SearchField value={search} onChange={setSearch} placeholder="Search subjects" /></div>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="megaphone" title="No announcements yet" />}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {rows && rows.length > 0 && (
        <ul className="announcelist">
          {rows.map((a) => (
            <li key={a.id} className="card">
              <div>
                <b>{a.subject}</b> <Badge value={a.status} />
                <p className="muted">{audience(a)}{a.send_email ? ' · email' : ' · studio only'}</p>
                <p className="message">{a.body}</p>
                {a.status === 'sent' && <p className="muted">Sent {a.sent_at ? new Date(a.sent_at).toLocaleString() : ''} to {a.audience_count?.toLocaleString()} creators{a.send_email ? `, ${a.emails_queued?.toLocaleString()} emails` : ''}</p>}
                {preview[a.id] && <p>{preview[a.id]}</p>}
              </div>
              {a.status === 'draft' && (
                <div className="actions">
                  <button onClick={() => check(a)}>Check audience</button>
                  {canSend && a.created_by !== myId && a.edited_by !== myId && <button className="primary" onClick={() => send(a)}>Approve and send</button>}
                  {canSend && (a.created_by === myId || a.edited_by === myId) && <span className="muted">You wrote or changed this, so another person must approve sending</span>}
                  {canWrite && <button onClick={async () => { if (await confirmAction('Cancel this draft?', 'Cancel draft')) run(() => sendData('POST', `announcements/${a.id}/cancel`, {})); }}>Cancel</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
