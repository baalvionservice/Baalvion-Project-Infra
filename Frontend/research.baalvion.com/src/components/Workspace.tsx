'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authed } from '@/lib/auth';
import { useAuth } from './Auth';
import { VerifyNotice } from './VerifyNotice';
import { Plan30 } from './Plan30';

const STATUSES = ['idea', 'scripting', 'production', 'review', 'scheduled', 'published', 'archived'] as const;
type Status = (typeof STATUSES)[number];
const STATUS_LABEL: Record<Status, string> = { idea: 'Ideas', scripting: 'Scripting', production: 'Production', review: 'Review', scheduled: 'Scheduled', published: 'Published', archived: 'Archived' };
const PLATFORMS = ['youtube', 'instagram', 'facebook', 'tiktok', 'linkedin', 'pinterest', 'x'];

interface Space { id: number; name: string; personal: boolean; role: string; require_approval: boolean; members: number; items: number }
interface Item {
  id: number; title: string; kind: string; status: Status; is_template: boolean; due_on: string | null; publish_on: string | null; published_on: string | null; published_url: string | null;
  assignee_id: string | null; approval: string; tags: string[]; has_script: boolean; targets: { platform: string; caption: string; scheduled_for?: string; status: string }[];
}
interface Detail extends Item {
  notes: string | null; script: string | null; description: string | null; checklist: { text: string; done: boolean }[]; your_role: string; require_approval: boolean;
  comments: { id: number; by: string; mine: boolean; kind: string; body: string; at: string }[];
}
interface Member { user_id: string; display_name: string; role: string; you: boolean }
interface Reminder { item_id: number; workspace_id: number; title: string; kind: string; date: string; state: 'overdue' | 'today' | 'soon' }
interface Report {
  by_status: Record<string, number>; published_in_period: number; on_time: { of: number; on_time: number; rate: number } | null; overdue: number; pipeline: number; days: number;
  per_week: { week_starting: string; published: number }[]; channels: { title: string; views_28d: number; subs_net_28d: number; days_with_data: number }[]; note: string;
}
const APPROVAL: Record<string, string> = { none: 'No approval asked', requested: 'Waiting for approval', approved: 'Approved', changes_requested: 'Changes requested' };
const fmt = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
const canEdit = (role: string) => role === 'owner' || role === 'editor';

function ItemEditor({ id, members, onClose, onChanged }: { id: number; members: Member[]; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null); const [error, setError] = useState(''); const [saved, setSaved] = useState('');
  const load = useCallback(() => authed<Detail>(`/api/account/content/${id}`).then(setD).catch((e) => setError(e instanceof Error ? e.message : 'Could not open it.')), [id]);
  useEffect(() => { load(); }, [load]);
  if (!d) return <div className="tile" style={{ marginTop: 16 }}>{error ? <p role="alert" className="alert bad">{error}</p> : 'Loading…'}</div>;
  const edit = canEdit(d.your_role);
  async function run(path: string, body: unknown, ok = '') {
    setError(''); setSaved('');
    try { await authed(`/api/account/content/${id}${path}`, { method: 'POST', body: JSON.stringify(body) }); if (ok) setSaved(ok); await load(); onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : 'That did not work.'); }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim();
    await run('', {
      title: s('title'), kind: s('kind'), notes: s('notes') || null, script: String(f.get('script') ?? '') || null, description: s('description') || null,
      tags: s('tags').split(',').map((t) => t.trim()).filter(Boolean), due_on: s('due_on') || null, publish_on: s('publish_on') || null, assignee_id: s('assignee_id') || null,
      published_url: s('published_url') || null,
    }, 'Saved.');
  }
  async function comment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const body = String(new FormData(form).get('body') ?? '').trim();
    if (!body) return; await run('/comments', { body }); form.reset();
  }
  async function addTarget(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    const t = { platform: String(f.get('platform')), caption: String(f.get('caption') ?? ''), ...(f.get('scheduled_for') ? { scheduled_for: String(f.get('scheduled_for')) } : {}), status: 'planned' };
    await run('', { targets: [...d!.targets, t] }); form.reset();
  }
  const dis = !edit;
  return (
    <section className="tile" aria-label="Item" style={{ marginTop: 16 }}>
      <p style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}><b>{d.is_template ? 'Template' : STATUS_LABEL[d.status]} · {APPROVAL[d.approval]}</b><button className="btn btn-quiet" onClick={onClose}>Close</button></p>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 8 }}>{error}</p>}
      {saved && <p role="status" className="alert" style={{ marginTop: 8 }}>{saved}</p>}
      <form onSubmit={save} style={{ display: 'grid', gap: 10, marginTop: 10 }}>
        <label>Title<input className="input" name="title" defaultValue={d.title} disabled={dis} required maxLength={200} /></label>
        <label>Type<select className="input" name="kind" defaultValue={d.kind} disabled={dis}><option value="video">Video</option><option value="short">Short</option><option value="post">Post</option></select></label>
        <label>Notes<textarea className="input" name="notes" rows={2} defaultValue={d.notes ?? ''} disabled={dis} maxLength={5000} /></label>
        <label>Script<textarea className="input" name="script" rows={8} defaultValue={d.script ?? ''} disabled={dis} maxLength={60000} /></label>
        <label>Description<textarea className="input" name="description" rows={3} defaultValue={d.description ?? ''} disabled={dis} maxLength={5000} /></label>
        <label>Tags, separated by commas<input className="input" name="tags" defaultValue={d.tags.join(', ')} disabled={dis} /></label>
        <label>Work due<input className="input" type="date" name="due_on" defaultValue={d.due_on ?? ''} disabled={dis} /></label>
        <label>Planned publish date<input className="input" type="date" name="publish_on" defaultValue={d.publish_on ?? ''} disabled={dis} /></label>
        <label>Assigned to<select className="input" name="assignee_id" defaultValue={d.assignee_id ?? ''} disabled={dis}><option value="">Nobody</option>{members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>
        <label>Link to the published post (add after you publish)<input className="input" type="url" name="published_url" defaultValue={d.published_url ?? ''} disabled={dis} /></label>
        {edit && <button className="btn btn-primary">Save changes</button>}
      </form>
      {d.require_approval && d.approval === 'approved' && edit && <p className="note" style={{ marginTop: 8 }}>This item is approved. Changing its text or plan will remove the approval.</p>}
      <h3 style={{ fontSize: 17, marginTop: 20 }}>Where it will go</h3>
      <p className="note">Nothing is posted for you. Plan a caption and date per platform, post it yourself, then mark it done.</p>
      <ul style={{ paddingLeft: 18 }}>{d.targets.map((t, i) => <li key={i}>{t.platform}{t.scheduled_for ? ` on ${fmt(t.scheduled_for)}` : ''}: {t.caption || 'no caption'} ({t.status === 'posted' ? 'posted by you' : 'planned'})
        {edit && <> <button className="btn btn-quiet" onClick={() => run('', { targets: d.targets.map((x, j) => (j === i ? { ...x, status: x.status === 'posted' ? 'planned' : 'posted' } : x)) })}>{t.status === 'posted' ? 'Undo' : 'I posted it'}</button> <button className="btn btn-quiet" onClick={() => run('', { targets: d.targets.filter((_, j) => j !== i) })}>Remove</button></>}</li>)}</ul>
      {edit && <form onSubmit={addTarget} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        <select className="input" name="platform" aria-label="Platform">{PLATFORMS.map((p) => <option key={p}>{p}</option>)}</select>
        <input className="input" name="caption" placeholder="Caption" maxLength={2200} style={{ flex: '1 1 200px' }} aria-label="Caption" />
        <input className="input" type="date" name="scheduled_for" aria-label="Date" />
        <button className="btn">Add</button>
      </form>}
      <h3 style={{ fontSize: 17, marginTop: 20 }}>Approval</h3>
      <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
        {(d.your_role === 'owner' || d.your_role === 'editor') && d.approval !== 'requested' && d.approval !== 'approved' && <button className="btn" onClick={() => run('/approval', { action: 'request' }, 'Approval requested.')}>Ask for approval</button>}
        {(d.your_role === 'owner' || d.your_role === 'reviewer') && d.approval === 'requested' && <>
          <button className="btn btn-primary" onClick={() => run('/approval', { action: 'approve' }, 'Approved.')}>Approve</button>
          <button className="btn" onClick={() => run('/approval', { action: 'changes' }, 'Changes requested.')}>Ask for changes</button></>}
      </p>
      <h3 style={{ fontSize: 17, marginTop: 20 }}>Comments</h3>
      <ul style={{ paddingLeft: 0 }}>{d.comments.map((c) => <li key={c.id} style={{ listStyle: 'none', padding: '6px 0', borderBottom: '1px solid var(--line)' }}><b>{c.by}</b> <small className="note">{new Date(c.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{c.kind === 'approval' ? ' · approval' : ''}</small><br />{c.body}</li>)}</ul>
      {d.your_role !== 'viewer' && <form onSubmit={comment} style={{ display: 'flex', gap: 8, marginTop: 8 }}><input className="input" name="body" placeholder="Write a comment" maxLength={2000} style={{ flex: 1 }} aria-label="Comment" /><button className="btn">Send</button></form>}
      {edit && <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
        <button className="btn" onClick={() => run('/duplicate', {}, d.is_template ? 'A new idea was made from this template.' : 'Copied as a new idea.')}>{d.is_template ? 'Use this template' : 'Duplicate'}</button>
        {!d.is_template && <button className="btn" onClick={() => run('/duplicate', { as_template: true }, 'Saved as a template.')}>Save as template</button>}
        <button className="btn btn-quiet" onClick={async () => { if (window.confirm('Delete this item and its comments?')) { await run('/remove', {}); onClose(); } }}>Delete</button>
      </p>}
    </section>
  );
}

function Team({ space, members, reload }: { space: Space; members: Member[]; reload: () => void }) {
  const [link, setLink] = useState(''); const [error, setError] = useState('');
  const owner = space.role === 'owner';
  const call = async (path: string, body: unknown) => { setError(''); try { return await authed<{ link?: string }>(`/api/account/workspaces/${space.id}${path}`, { method: 'POST', body: JSON.stringify(body) }); } catch (e) { setError(e instanceof Error ? e.message : 'That did not work.'); return null; } };
  return (
    <div>
      {error && <p role="alert" className="alert bad" style={{ marginTop: 10 }}>{error}</p>}
      <ul style={{ paddingLeft: 0, marginTop: 12 }}>{members.map((m) => (
        <li key={m.user_id} style={{ listStyle: 'none', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
          <span style={{ flex: '1 1 200px' }}><b>{m.display_name}</b>{m.you ? ' (you)' : ''}</span>
          {owner && m.role !== 'owner' ? <select className="input" aria-label={`Role of ${m.display_name}`} value={m.role} onChange={async (e) => { await call(`/members/${m.user_id}/role`, { role: e.target.value }); reload(); }}><option value="editor">Editor</option><option value="reviewer">Reviewer</option><option value="viewer">Viewer</option></select> : <span>{m.role}</span>}
          {((owner && m.role !== 'owner') || (m.you && m.role !== 'owner')) && <button className="btn btn-quiet" onClick={async () => { if (window.confirm(m.you ? 'Leave this workspace?' : `Remove ${m.display_name}?`)) { await call(`/members/${m.user_id}/remove`, {}); reload(); } }}>{m.you ? 'Leave' : 'Remove'}</button>}
        </li>))}</ul>
      <p className="note" style={{ marginTop: 10 }}>Editors write and plan, reviewers comment and approve, viewers only read. Only the owner manages the team.</p>
      {owner && !space.personal && (
        <div style={{ marginTop: 14 }}>
          <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(['editor', 'reviewer', 'viewer'] as const).map((r) => <button key={r} className="btn" onClick={async () => { const x = await call('/invites', { role: r }); if (x?.link) setLink(x.link); }}>Invite an {r}</button>)}
          </p>
          {link && <p style={{ marginTop: 10 }}>Send this link (works once, for 7 days):<br /><input className="input" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" /></p>}
          <label style={{ display: 'flex', gap: 8, marginTop: 12 }}><input type="checkbox" checked={space.require_approval} onChange={async (e) => { await call('/settings', { require_approval: e.target.checked }); reload(); }} /> Require approval before an item can be scheduled or published</label>
        </div>
      )}
      {owner && space.personal && <p className="note" style={{ marginTop: 10 }}>This is your personal workspace. Create a team workspace to invite people (needs a plan with more than one seat).</p>}
    </div>
  );
}

function ReportView({ id }: { id: number }) {
  const [r, setR] = useState<Report | null>(null);
  useEffect(() => { authed<Report>(`/api/account/workspaces/${id}/report`).then(setR).catch(() => setR(null)); }, [id]);
  if (!r) return <div className="skeleton" style={{ height: 100, marginTop: 14 }} />;
  return (
    <div>
      <div className="tiles" style={{ marginTop: 14 }}>
        <div className="tile"><small>Published, last {r.days} days</small><b>{r.published_in_period}</b></div>
        <div className="tile"><small>On time</small><b>{r.on_time ? `${r.on_time.rate}%` : 'n/a'}</b></div>
        <div className="tile"><small>Overdue</small><b>{r.overdue}</b></div>
        <div className="tile"><small>In the pipeline</small><b>{r.pipeline}</b></div>
      </div>
      {!r.on_time && <p className="note">On-time rate needs published items that had a planned date.</p>}
      {r.per_week.length > 0 && <ul style={{ paddingLeft: 18 }}>{r.per_week.map((w) => <li key={w.week_starting}>Week of {fmt(w.week_starting)}: {w.published} published</li>)}</ul>}
      <h3 style={{ fontSize: 17, marginTop: 16 }}>Your connected channels, last 28 days</h3>
      {r.channels.length ? <ul style={{ paddingLeft: 18 }}>{r.channels.map((c) => <li key={c.title}>{c.title}: {c.days_with_data ? `${c.views_28d.toLocaleString('en-GB')} views, ${c.subs_net_28d >= 0 ? '+' : ''}${c.subs_net_28d} subscribers` : 'no synced data yet'}</li>)}</ul> : <p className="note">No channel connected. Connect one under My channels to see real numbers here.</p>}
      <p className="note" style={{ marginTop: 10 }}>{r.note}</p>
    </div>
  );
}

const TABS = [['board', 'Board'], ['calendar', 'Calendar'], ['library', 'Library'], ['plan', '30-day plan'], ['team', 'Team'], ['report', 'Report']] as const;

export function Workspace() {
  const router = useRouter();
  const { status, verified } = useAuth();
  const [spaces, setSpaces] = useState<Space[]>([]); const [sid, setSid] = useState<number | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('board');
  const [items, setItems] = useState<Item[]>([]); const [templates, setTemplates] = useState<Item[]>([]); const [members, setMembers] = useState<Member[]>([]);
  const [open, setOpen] = useState<number | null>(null); const [reminders, setReminders] = useState<Reminder[]>([]);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const space = spaces.find((s) => s.id === sid) ?? null;

  const loadSpaces = useCallback(async () => {
    try { const r = await authed<{ items: Space[] }>('/api/account/workspaces'); setSpaces(r.items); setSid((cur) => cur ?? r.items[0]?.id ?? null); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load your workspaces.'); }
  }, []);
  const loadItems = useCallback(async () => {
    if (!sid) return;
    try {
      setItems(await authed<Item[]>(`/api/account/workspaces/${sid}/items`)); setTemplates(await authed<Item[]>(`/api/account/workspaces/${sid}/items?templates=1`));
      setMembers((await authed<{ items: Member[] }>(`/api/account/workspaces/${sid}/members`)).items);
      setReminders((await authed<{ items: Reminder[] }>('/api/account/planner/reminders')).items);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load items.'); }
  }, [sid]);

  useEffect(() => { if (status === 'out') router.replace('/login?next=%2Fworkspace'); if (status === 'in') loadSpaces(); }, [status, router, loadSpaces]);
  useEffect(() => { loadItems(); }, [loadItems]);
  // An invitation link: /workspace?join=CODE
  useEffect(() => {
    if (status !== 'in' || !verified) return;
    const code = new URLSearchParams(window.location.search).get('join');
    if (!code) return;
    const name = window.prompt('What name should your team see for you?') || 'Member';
    authed<{ workspace_id: number; name: string }>('/api/account/workspaces/join', { method: 'POST', body: JSON.stringify({ code, display_name: name }) })
      .then((r) => { setNotice(`You joined ${r.name}.`); window.history.replaceState({}, '', '/workspace'); return loadSpaces().then(() => setSid(r.workspace_id)); })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not use that invitation.'));
  }, [status, verified, loadSpaces]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    try { const it = await authed<Item>(`/api/account/workspaces/${sid}/items`, { method: 'POST', body: JSON.stringify({ title: String(f.get('title')).trim(), kind: String(f.get('kind')) }) }); form.reset(); setError(''); await loadItems(); await loadSpaces(); setOpen(it.id); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not add it.'); }
  }
  async function move(id: number, to: string) {
    try { await authed(`/api/account/content/${id}/move`, { method: 'POST', body: JSON.stringify({ status: to }) }); setError(''); loadItems(); } catch (err) { setError(err instanceof Error ? err.message : 'Could not move it.'); }
  }
  async function newSpace() {
    const name = window.prompt('Name of the new team workspace'); if (!name) return;
    try { const r = await authed<{ id: number }>('/api/account/workspaces', { method: 'POST', body: JSON.stringify({ name, display_name: 'Owner' }) }); await loadSpaces(); setSid(r.id); setError(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not create it.'); }
  }

  if (status !== 'in') return <div className="wrap page-top" style={{ minHeight: '60vh' }}><div className="skeleton" style={{ height: 120, marginTop: 40 }} /></div>;
  const edit = space ? canEdit(space.role) : false;
  const dated = items.filter((i) => i.publish_on || i.due_on).flatMap((i) => [i.publish_on && { d: i.publish_on, i, what: 'publish' }, i.due_on && { d: i.due_on, i, what: 'work due' }].filter(Boolean) as { d: string; i: Item; what: string }[]).filter((x) => x.d.startsWith(month)).sort((a, b) => a.d.localeCompare(b.d));
  const shiftMonth = (n: number) => { const d = new Date(`${month}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  const row = (i: Item) => (
    <li key={i.id} style={{ listStyle: 'none', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
      <button className="btn btn-quiet" style={{ flex: '1 1 220px', textAlign: 'left' }} onClick={() => setOpen(i.id)}><b>{i.title}</b> <small className="note">{i.kind}{i.publish_on ? ` · publish ${fmt(i.publish_on)}` : ''}{i.has_script ? ' · script' : ''}</small></button>
      {edit && !i.is_template && <select className="input" aria-label={`Status of ${i.title}`} value={i.status} onChange={(e) => move(i.id, e.target.value)}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>}
    </li>
  );

  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, minHeight: '65vh', maxWidth: 1000 }}>
      <span className="kicker">Workspace</span>
      <h1 style={{ fontSize: 'clamp(30px, 4.5vw, 46px)', marginTop: 10, letterSpacing: '-0.04em' }}>Plan, make and publish</h1>
      <VerifyNotice />
      {notice && <p role="status" className="alert" style={{ marginTop: 14 }}>{notice}</p>}
      {error && <p role="alert" className="alert bad" style={{ marginTop: 14 }}>{error}</p>}
      {reminders.length > 0 && (
        <div className="alert warn" role="status" style={{ marginTop: 14, display: 'block' }}>
          <b>Needs attention</b>
          {reminders.slice(0, 5).map((r) => <button key={`${r.item_id}${r.kind}`} className="btn btn-quiet" style={{ display: 'block' }} onClick={() => { setSid(r.workspace_id); setOpen(r.item_id); }}>{r.state === 'overdue' ? 'Overdue' : r.state === 'today' ? 'Today' : 'Soon'}: {r.title} ({r.kind} {fmt(r.date)})</button>)}
        </div>
      )}
      <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 16 }}>
        <select className="input" aria-label="Workspace" value={sid ?? ''} onChange={(e) => { setSid(Number(e.target.value)); setOpen(null); }}>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}{s.personal ? ' (personal)' : ''} · {s.role}</option>)}</select>
        <button className="btn" onClick={newSpace}>New team workspace</button>
      </p>
      <div role="tablist" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'btn btn-primary' : 'btn'} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {edit && tab !== 'team' && tab !== 'report' && tab !== 'plan' && (
        <form className="bv-fields" onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          <input className="input" name="title" placeholder="New idea or video title" required maxLength={200} aria-label="Title" style={{ flex: '1 1 260px' }} />
          <select className="input" name="kind" aria-label="Type"><option value="video">Video</option><option value="short">Short</option><option value="post">Post</option></select>
          <button className="btn btn-primary">Add</button>
        </form>
      )}
      {tab === 'board' && (items.length === 0 ? <p className="note" style={{ marginTop: 18 }}>Nothing here yet. Add your first idea above, or turn a saved keyword into a video.</p> : (
        <div style={{ display: 'grid', gap: 14, marginTop: 18, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
          {STATUSES.filter((s) => s !== 'archived').map((s) => (
            <section key={s} aria-label={STATUS_LABEL[s]}><h2 style={{ fontSize: 15 }}>{STATUS_LABEL[s]} ({items.filter((i) => i.status === s).length})</h2><ul style={{ paddingLeft: 0 }}>{items.filter((i) => i.status === s).map(row)}</ul></section>
          ))}
        </div>
      ))}
      {tab === 'calendar' && (
        <div style={{ marginTop: 18 }}>
          <p style={{ display: 'flex', gap: 8, alignItems: 'center' }}><button className="btn" onClick={() => shiftMonth(-1)} aria-label="Previous month">‹</button><b>{new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b><button className="btn" onClick={() => shiftMonth(1)} aria-label="Next month">›</button></p>
          {dated.length ? <ul style={{ paddingLeft: 0 }}>{dated.map((x) => <li key={`${x.i.id}${x.what}`} style={{ listStyle: 'none', padding: '6px 0', borderBottom: '1px solid var(--line)' }}><b>{fmt(x.d)}</b> · {x.what} · <button className="btn btn-quiet" onClick={() => setOpen(x.i.id)}>{x.i.title}</button> <small className="note">{STATUS_LABEL[x.i.status]}</small></li>)}</ul> : <p className="note" style={{ marginTop: 10 }}>Nothing planned this month. Give an item a work date or a publish date and it shows up here.</p>}
        </div>
      )}
      {tab === 'library' && (
        <div style={{ marginTop: 18 }}>
          <h2 style={{ fontSize: 18 }}>Ideas</h2><ul style={{ paddingLeft: 0 }}>{items.filter((i) => i.status === 'idea').map(row)}</ul>
          <h2 style={{ fontSize: 18, marginTop: 18 }}>Scripts</h2><ul style={{ paddingLeft: 0 }}>{items.filter((i) => i.has_script).map(row)}</ul>
          <h2 style={{ fontSize: 18, marginTop: 18 }}>Published videos</h2><ul style={{ paddingLeft: 0 }}>{items.filter((i) => i.status === 'published').map(row)}</ul>
          <h2 style={{ fontSize: 18, marginTop: 18 }}>Templates</h2>{templates.length ? <ul style={{ paddingLeft: 0 }}>{templates.map(row)}</ul> : <p className="note">Open any item and choose &quot;Save as template&quot; to reuse its script and checklist.</p>}
        </div>
      )}
      {tab === 'plan' && sid && <Plan30 workspaceId={sid} edit={edit} onOpen={setOpen} onChanged={() => { loadItems(); loadSpaces(); }} />}
      {tab === 'team' && space && <Team space={space} members={members} reload={() => { loadSpaces(); loadItems(); }} />}
      {tab === 'report' && sid && <ReportView id={sid} />}
      {open && <ItemEditor key={open} id={open} members={members} onClose={() => setOpen(null)} onChanged={() => { loadItems(); loadSpaces(); }} />}
    </div>
  );
}
