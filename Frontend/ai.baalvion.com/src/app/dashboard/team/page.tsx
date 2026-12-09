'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, Plus, Users } from 'lucide-react';
import { api } from '@/lib/api/client';
import { canManage, useWorkspaces, type Workspace, type WorkspaceRole } from '@/lib/workspaces';
import { credits as fmtCredits, date, relativeTime } from '@/lib/format';
import { WorkspaceSwitcher } from '@/components/team/workspace-switcher';
import { Badge, BarChart, Button, Dialog, EmptyState, ErrorState, Field, Input, LoadingState, Notice, PageHeader, Select, Stat, useToast } from '@/components/ui';

interface Member { userId: string; name: string; you: boolean; role: WorkspaceRole; joinedAt: string; monthlyCreditLimit?: number | null; spentThisMonth?: number }
interface Invite { id: string; role: string; label: string | null; monthlyCreditLimit: number; expiresAt: string }
interface Dashboard { scope: 'team' | 'you'; month: { credits: number; jobs: number; failed: number }; daily: { day: string; credits: number }[]; members: number; files: number; projects: number }
interface Activity { id: number; action: string; at: string; by: string }

const ROLE_HELP: Record<string, string> = {
  admin: 'Invites and removes editors and viewers, and does everything an editor does.',
  editor: 'Creates and edits content, and generates within their credit limit.',
  viewer: 'Sees shared content. Cannot change it or spend credits.',
};
const ACTION: Record<string, string> = {
  'workspace.create': 'created the team', 'workspace.update': 'changed team settings', 'workspace.invite': 'created an invitation',
  'workspace.invite_revoke': 'withdrew an invitation', 'workspace.join': 'joined', 'workspace.member_update': 'changed a member',
  'workspace.member_remove': 'removed a member', 'workspace.leave': 'left', 'workspace.transfer': 'transferred ownership',
  'brand.create': 'added a brand', 'brand.delete': 'deleted a brand',
  'post.schedule': 'scheduled a post', 'post.queue': 'queued a post', 'post.delete': 'deleted a post',
  'workflow.create': 'saved a workflow', 'workflow.delete': 'deleted a workflow', 'workflow.run': 'started a workflow',
  'workflow.approve': 'approved a workflow step', 'workflow.reject': 'rejected a workflow step', 'workflow.cancel': 'cancelled a workflow run',
};

function Members({ ws, onChanged }: { ws: Workspace; onChanged: () => void }) {
  const toast = useToast();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [role, setRole] = useState('editor');
  const [link, setLink] = useState<string | null>(null);
  const manager = canManage(ws);
  const owner = ws.role === 'owner';

  const load = useCallback(async () => {
    const [m, i] = await Promise.all([
      api.get<Member[]>(`/workspaces/${ws.id}/members`),
      manager ? api.get<Invite[]>(`/workspaces/${ws.id}/invites`) : null,
    ]);
    if (m.ok) setMembers(m.data); else setError(m.error.message);
    if (i?.ok) setInvites(i.data);
  }, [ws.id, manager]);
  useEffect(() => { void load(); }, [load]);

  const act = async (request: Promise<{ ok: boolean; error?: { message: string } }>, done: string) => {
    const r = await request;
    if (!r.ok) return toast('error', r.error!.message);
    toast('ok', done);
    await load();
    onChanged();
  };

  async function invite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await api.post<{ token: string }>(`/workspaces/${ws.id}/invites`, {
      role, label: String(f.get('label') || '') || undefined, ...(owner ? { monthlyCreditLimit: Number(f.get('limit') || 0) } : {}),
    });
    if (!r.ok) return toast('error', r.error.message);
    setLink(`${window.location.origin}/team/join?token=${r.data.token}`);
    void load();
  }

  if (error) return <ErrorState message={error} />;
  if (!members) return <LoadingState rows={3} />;

  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="heading text-lg">Members</h2>
        {manager && <Button size="sm" onClick={() => { setLink(null); setInviting(true); }}><Plus className="h-4 w-4" /> Invite</Button>}
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {members.map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center gap-3 py-3 text-sm">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{m.name}</span>{m.you && <span className="text-muted"> (you)</span>}
              <span className="block text-xs text-muted">Joined {date(m.joinedAt)}{m.spentThisMonth !== undefined && ` · ${fmtCredits(m.spentThisMonth)} used this month`}</span>
            </span>
            {m.role === 'owner' || !manager || (!owner && m.role === 'admin') ? <Badge>{m.role}</Badge> : (
              <Select aria-label={`Role of ${m.name}`} value={m.role} className="h-9 w-32"
                onChange={(e) => act(api.patch(`/workspaces/${ws.id}/members/${m.userId}`, { role: e.target.value }), 'Role changed')}>
                {(owner ? ['admin', 'editor', 'viewer'] : ['editor', 'viewer']).map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
            )}
            {owner && m.role !== 'owner' && (
              <label className="flex items-center gap-2 text-xs text-muted">Credits a month
                <Input key={String(m.monthlyCreditLimit)} type="number" min={0} className="h-9 w-24" placeholder="No limit" defaultValue={m.monthlyCreditLimit ?? ''}
                  onBlur={(e) => {
                    const next = e.target.value === '' ? null : Number(e.target.value);
                    if (next !== m.monthlyCreditLimit) void act(api.patch(`/workspaces/${ws.id}/members/${m.userId}`, { monthlyCreditLimit: next }), 'Limit saved');
                  }} />
              </label>
            )}
            {m.role !== 'owner' && (m.you || (manager && (owner || m.role !== 'admin'))) && (
              <Button size="sm" variant="ghost" onClick={() => { if (confirm(m.you ? `Leave ${ws.name}?` : `Remove ${m.name} from ${ws.name}?`)) void act(api.delete(`/workspaces/${ws.id}/members/${m.userId}`), m.you ? 'You left the team' : 'Removed'); }}>
                {m.you ? 'Leave' : 'Remove'}
              </Button>
            )}
            {owner && m.role !== 'owner' && (
              <Button size="sm" variant="ghost" onClick={() => { if (confirm(`Make ${m.name} the owner? Their credits will pay for the team, and every spending limit resets to zero.`)) void act(api.post(`/workspaces/${ws.id}/transfer`, { userId: m.userId }), 'Ownership transferred'); }}>Make owner</Button>
            )}
          </li>
        ))}
      </ul>

      {invites.length > 0 && (
        <div className="mt-5">
          <p className="eyebrow mb-2">Open invitations</p>
          <ul className="space-y-1 text-sm">
            {invites.map((i) => (
              <li key={i.id} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate">{i.label || 'Unnamed'} <span className="text-muted">· {i.role} · expires {date(i.expiresAt)}</span></span>
                <Button size="sm" variant="ghost" onClick={() => act(api.delete(`/workspaces/${ws.id}/invites/${i.id}`), 'Invitation withdrawn')}>Withdraw</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog open={inviting} onClose={() => setInviting(false)} title={`Invite to ${ws.name}`}>
        {link ? (
          <div className="space-y-4">
            <Notice tone="warn">We do not send email yet. Copy this link and send it to the person yourself. It works once, for 7 days, for whoever opens it first, and is not shown again.</Notice>
            <Input readOnly value={link} aria-label="Invitation link" onFocus={(e) => e.currentTarget.select()} />
            <Button onClick={() => navigator.clipboard.writeText(link).then(() => toast('ok', 'Link copied'), () => toast('error', 'Select the link and copy it by hand.'))}><Copy className="h-4 w-4" /> Copy link</Button>
          </div>
        ) : (
          <form onSubmit={invite} className="space-y-4">
            <Field label="Who is it for?" htmlFor="inv-label" hint="Only you see this note."><Input id="inv-label" name="label" maxLength={120} /></Field>
            <Field label="Role" htmlFor="inv-role" hint={ROLE_HELP[role]}>
              <Select id="inv-role" value={role} onChange={(e) => setRole(e.target.value)}>
                {(owner ? ['editor', 'viewer', 'admin'] : ['editor', 'viewer']).map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
            </Field>
            {owner && <Field label="Credits they may spend each month" htmlFor="inv-limit" hint="From your balance. Zero means they cannot generate in this team."><Input id="inv-limit" name="limit" type="number" min={0} defaultValue={0} /></Field>}
            <Button type="submit">Create invitation link</Button>
          </form>
        )}
      </Dialog>
    </section>
  );
}

function TeamDetail({ ws }: { ws: Workspace }) {
  const toast = useToast();
  const { reload, select } = useWorkspaces();
  const [data, setData] = useState<Dashboard | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const manager = canManage(ws);

  useEffect(() => {
    api.get<Dashboard>(`/workspaces/${ws.id}/dashboard`).then((r) => (r.ok ? setData(r.data) : setError(r.error.message)));
    if (manager) api.get<Activity[]>(`/workspaces/${ws.id}/activity`).then((r) => r.ok && setActivity(r.data));
  }, [ws.id, manager, version]);

  async function saveSettings(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const cap = String(f.get('cap') ?? '');
    const r = await api.patch(`/workspaces/${ws.id}`, {
      name: String(f.get('name')), timezone: String(f.get('timezone')),
      ...(ws.role === 'owner' ? { monthlyCreditCap: cap === '' ? null : Number(cap) } : {}),
    });
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', 'Saved');
    await reload();
    setVersion((v) => v + 1);
  }

  async function destroy() {
    if (prompt(`This deletes ${ws.name}, its shared files and projects. Type the team name to confirm.`) !== ws.name) return;
    const r = await api.delete(`/workspaces/${ws.id}`);
    if (!r.ok) return toast('error', r.error.message);
    select('personal');
    await reload();
    toast('ok', 'Team deleted');
  }

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState rows={4} />;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={data.scope === 'team' ? 'Team credits this month' : 'Your credits this month'} value={data.month.credits.toLocaleString('en-IN')} hint={ws.monthlyCreditCap !== null ? `Team cap ${ws.monthlyCreditCap.toLocaleString('en-IN')}` : ws.myMonthlyCreditLimit !== null ? `Your limit ${ws.myMonthlyCreditLimit.toLocaleString('en-IN')}` : undefined} />
        <Stat label="Generations this month" value={data.month.jobs} hint={data.month.failed ? `${data.month.failed} failed` : undefined} />
        <Stat label="Members" value={data.members} />
        <Stat label="Shared" value={data.projects} hint={`projects · ${data.files} files`} />
      </div>
      {data.daily.length > 0 && <div className="card p-5"><BarChart label="Credits per day, last 30 days" data={data.daily.map((d) => ({ day: d.day, value: d.credits }))} format={(n) => fmtCredits(n)} /></div>}
      <Members ws={ws} onChanged={() => { setVersion((v) => v + 1); void reload(); }} />
      {manager && (
        <section className="card p-5">
          <h2 className="heading mb-4 text-lg">Team settings</h2>
          <form onSubmit={saveSettings} className="grid gap-4 sm:grid-cols-3">
            <Field label="Name" htmlFor="t-name"><Input id="t-name" name="name" required maxLength={80} defaultValue={ws.name} /></Field>
            <Field label="Time zone" htmlFor="t-tz" hint="Used by the publishing queue."><Input id="t-tz" name="timezone" required defaultValue={ws.timezone} /></Field>
            {ws.role === 'owner' && <Field label="Monthly credit cap" htmlFor="t-cap" hint="For the whole team. Empty means no cap."><Input id="t-cap" name="cap" type="number" min={0} defaultValue={ws.monthlyCreditCap ?? ''} /></Field>}
            <div className="sm:col-span-3"><Button type="submit" size="sm">Save settings</Button></div>
          </form>
          {ws.role === 'owner' && <div className="mt-6 border-t border-line pt-4"><Button variant="danger" size="sm" onClick={destroy}>Delete team</Button></div>}
        </section>
      )}
      {manager && activity.length > 0 && (
        <section className="card p-5">
          <h2 className="heading mb-3 text-lg">Activity</h2>
          <ul className="max-h-72 space-y-1.5 overflow-y-auto text-sm">
            {activity.map((a) => <li key={a.id} className="flex justify-between gap-3"><span>{a.by} {ACTION[a.action] ?? 'made a change'}</span><span className="shrink-0 text-muted">{relativeTime(a.at)}</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function TeamPage() {
  const toast = useToast();
  const { workspaces, current, error, select, reload } = useWorkspaces();
  const [creating, setCreating] = useState(false);
  // Null until loaded, so Save cannot replace a name that is not on screen yet.
  const [myName, setMyName] = useState<string | null>(null);
  useEffect(() => {
    api.get<{ displayName: string | null }>('/workspaces/profile').then((r) => r.ok && setMyName(r.data.displayName ?? ''));
  }, []);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const r = await api.post<Workspace>('/workspaces', { name: String(new FormData(e.currentTarget).get('name')), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (!r.ok) return toast('error', r.error.message);
    setCreating(false);
    await reload();
    select(r.data.id);
  }
  async function saveName(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const r = await api.put('/workspaces/profile', { displayName: myName });
    toast(r.ok ? 'ok' : 'error', r.ok ? 'Teammates will see this name.' : r.error.message);
  }

  return (
    <>
      <PageHeader eyebrow="Team" title="Teams" description="Share projects, brands and content, and let others create with credits you control." actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New team</Button>} />
      {error ? <ErrorState message={error} /> : !workspaces ? <LoadingState rows={3} /> : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <WorkspaceSwitcher />
            <form onSubmit={saveName} className="flex items-end gap-2">
              <Field label="Your name in teams" htmlFor="displayName" className="flex-1"><Input id="displayName" maxLength={60} placeholder="Shown to teammates" value={myName ?? ''} disabled={myName === null} onChange={(e) => setMyName(e.target.value)} /></Field>
              <Button type="submit" variant="secondary" disabled={myName === null}>Save</Button>
            </form>
          </div>
          {current?.kind === 'team' ? <TeamDetail key={current.id} ws={current} /> : (
            <EmptyState icon={<Users className="h-5 w-5" />} title={workspaces.length > 1 ? 'Choose a team above' : 'You are not in a team yet'} body="Your personal workspace is private to you. Create a team to invite others, or open an invitation link someone sent you."
              action={<Button size="sm" onClick={() => setCreating(true)}>Create a team</Button>} />
          )}
        </div>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} title="New team">
        <form onSubmit={create} className="space-y-4">
          <Field label="Team name" htmlFor="team-name"><Input id="team-name" name="name" required maxLength={80} /></Field>
          <p className="text-sm text-muted">You become the owner. When members generate in this team, your credits pay, up to the limit you give each of them.</p>
          <Button type="submit">Create team</Button>
        </form>
      </Dialog>
    </>
  );
}
