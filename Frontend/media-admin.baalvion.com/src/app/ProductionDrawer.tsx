'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { fetchData, sendData, type Row } from '@/lib/api';
import { KINDS, PLATFORMS, shortDate, STAGES, type Person, type Production, type ProductionTask } from '@/lib/production';
import { toast } from './ui/feedback';
import { Alert, Loading, title } from './ui/kit';

type Detail = Production & { tasks: ProductionTask[] };

/** The form's local date and time, as the ISO text the service expects. */
const toIso = (value: string) => (value ? new Date(value).toISOString() : '');
const toInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

interface Props {
  /** Null creates a new production. */
  id: number | null;
  canManage: boolean;
  canLinkCreators: boolean;
  close: () => void;
  changed: () => void;
}

export function ProductionDrawer({ id, canManage, canLinkCreators, close, changed }: Props) {
  const [current, setCurrent] = useState(id);
  const [item, setItem] = useState<Detail | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [creators, setCreators] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  const load = useCallback(async (target: number) => {
    setItem(await fetchData<Detail>(`productions/${target}`));
  }, []);

  useEffect(() => {
    dialog.current?.showModal();
    fetchData<Person[]>('productions/people').then(setPeople, () => setError('Could not load the team.'));
    if (canLinkCreators) fetchData<Row[]>('creator-options').then(setCreators, () => setError('Could not load creators.'));
  }, [canLinkCreators]);

  useEffect(() => {
    if (current) load(current).catch(() => setError('Could not load this production.'));
  }, [current, load]);

  async function attempt(work: () => Promise<unknown>, done: string) {
    setSaving(true);
    try {
      await work();
      setError('');
      toast(done);
      changed();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    // Leave out what this role cannot see, so saving does not clear it.
    const body = { ...values, ...(values.publish_at === undefined ? {} : { publish_at: toIso(values.publish_at) }) };
    if (current) {
      await attempt(async () => {
        await sendData('PATCH', `productions/${current}`, body);
        await load(current);
      }, 'Saved');
    } else {
      await attempt(async () => {
        const { status, published_url, ...fresh } = body as Record<string, string>;
        const created = await sendData<Production>('POST', 'productions', fresh);
        setCurrent(created.id);
      }, 'Production created');
    }
  }

  async function onAddTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const saved = await attempt(async () => {
      await sendData('POST', `productions/${current}/tasks`, values);
      await load(current!);
    }, 'Task added');
    if (saved) form.reset();
  }

  const tick = (task: ProductionTask) =>
    attempt(async () => {
      await sendData('PATCH', `production-tasks/${task.id}`, { done: !task.done_at });
      await load(current!);
    }, task.done_at ? 'Task reopened' : 'Task done');

  const ready = !current || item !== null;
  const name = (staffId: number | null) => people.find((p) => p.id === staffId)?.display_name;

  return (
    <dialog ref={dialog} className="drawer" aria-label="Production" onCancel={close} onClick={(e) => e.target === dialog.current && close()}>
      <div className="drawerbody">
        <div className="drawerhead">
          <h2>{current ? item?.title ?? 'Loading…' : 'New production'}</h2>
          <button type="button" onClick={close}>Close</button>
        </div>
        {error && <Alert>{error}</Alert>}
        {!ready && !error && <Loading />}
        {ready && (
          <form onSubmit={onSave} key={`${current}-${item?.status}-${creators.length}-${people.length}`}>
            <fieldset disabled={!canManage || saving} className="form">
              <label className="wide">Title<input name="title" required minLength={2} maxLength={160} defaultValue={item?.title} autoFocus={!current} /></label>
              <label>
                Type
                <select name="kind" defaultValue={item?.kind ?? 'video'}>{KINDS.map((k) => <option key={k} value={k}>{title(k)}</option>)}</select>
              </label>
              {current && (
                <label>
                  Stage
                  <select name="status" defaultValue={item?.status}>{STAGES.map((s) => <option key={s} value={s}>{title(s)}</option>)}</select>
                </label>
              )}
              <label>
                Platform
                <select name="platform" defaultValue={item?.platform ?? ''}>
                  <option value="">Not set</option>
                  {PLATFORMS.map((p) => <option key={p} value={p}>{title(p)}</option>)}
                </select>
              </label>
              <label>
                Priority
                <select name="priority" defaultValue={item?.priority ?? 'normal'}>{['low', 'normal', 'high'].map((p) => <option key={p} value={p}>{title(p)}</option>)}</select>
              </label>
              <label>
                Owner
                <select name="owner_staff_id" defaultValue={item?.owner_staff_id ?? ''}>
                  <option value="">Unassigned</option>
                  {item?.owner_staff_id && !name(item.owner_staff_id) && <option value={item.owner_staff_id}>{item.owner_name} (no access)</option>}
                  {people.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                </select>
              </label>
              {/* Hidden if the list failed to load, so saving cannot silently unlink the creator. */}
              {canLinkCreators && (creators.length > 0 || !item?.creator_id) && (
                <label>
                  Creator
                  <select name="creator_id" defaultValue={item?.creator_id ?? ''}>
                    <option value="">None</option>
                    {creators.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}
                  </select>
                  <span className="muted">The creator sees the title, stage and dates, not your notes.</span>
                </label>
              )}
              <label>Deadline<input type="date" name="due_date" defaultValue={item?.due_date ?? ''} /></label>
              <label>Publish date and time<input type="datetime-local" name="publish_at" defaultValue={toInput(item?.publish_at ?? null)} /></label>
              {current && <label className="wide">Published link<input type="url" name="published_url" placeholder="https://" defaultValue={item?.published_url ?? ''} /></label>}
              <label className="wide">Notes and brief<textarea name="notes" rows={5} maxLength={5000} defaultValue={item?.notes ?? ''} /></label>
              {canManage && <div className="wide"><button className="primary">{current ? 'Save changes' : 'Create'}</button></div>}
            </fieldset>
          </form>
        )}

        {current && item && (
          <>
            <h3>Tasks · {item.tasks.filter((t) => t.done_at).length} of {item.tasks.length} done</h3>
            <ul className="tasks">
              {item.tasks.map((task) => (
                <li key={task.id}>
                  <label className="check">
                    <input type="checkbox" checked={Boolean(task.done_at)} disabled={!canManage || saving} onChange={() => tick(task)} />
                    <span className={task.done_at ? 'done' : undefined}>{task.title}</span>
                  </label>
                  <small>{[name(task.assignee_staff_id), task.due_date && shortDate(task.due_date)].filter(Boolean).join(' · ')}</small>
                </li>
              ))}
            </ul>
            {item.tasks.length === 0 && <p className="muted">No tasks yet.</p>}
            {canManage && (
              <form onSubmit={onAddTask} className="inlineform">
                <input name="title" aria-label="Task" placeholder="Add a task" required minLength={2} maxLength={160} />
                <select name="assignee_staff_id" aria-label="Assign to" defaultValue="">
                  <option value="">Unassigned</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                </select>
                <input type="date" name="due_date" aria-label="Task deadline" />
                <button disabled={saving}>Add</button>
              </form>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
