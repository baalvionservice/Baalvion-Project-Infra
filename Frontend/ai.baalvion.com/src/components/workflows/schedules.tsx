'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '@/lib/api/client';
import type { LibraryFile } from '@/lib/studio-types';
import type { Definition } from '@/lib/workflow-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { LibraryPicker } from '@/components/content/library-picker';
import { Button, Field, Input, Notice, Select, Textarea, useToast } from '@/components/ui';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface Schedule { id: string; frequency: 'daily' | 'weekly'; day: number | null; time: string; maxCredits: number; active: boolean; nextRunAt: string | null; lastRunId: string | null; lastError: string | null }

export function Schedules({ ws, workflowId, def }: { ws: Workspace; workflowId: string; def: Definition }) {
  const toast = useToast();
  const base = `/workspaces/${ws.id}`;
  const [list, setList] = useState<Schedule[]>([]);
  const [open, setOpen] = useState(false);
  const [frequency, setFrequency] = useState<'daily' | 'weekly'>('daily');
  const [values, setValues] = useState<Record<string, string>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState<{ key: string; kind: LibraryFile['kind'] } | null>(null);

  const load = useCallback(async () => {
    const r = await api.get<{ schedules: Schedule[] }>(`${base}/workflows/${workflowId}/schedules`);
    if (r.ok) setList(r.data.schedules);
  }, [base, workflowId]);
  useEffect(() => { void load(); }, [load]);

  const send = async (request: Promise<{ ok: boolean; error?: { message: string } }>) => {
    const r = await request;
    if (!r.ok) { toast('error', r.error!.message); return false; }
    await load();
    return true;
  };

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = await send(api.post(`${base}/workflows/${workflowId}/schedules`, {
      frequency, time: String(f.get('time')), maxCredits: Number(f.get('max')), inputs: values, ...(frequency === 'weekly' ? { day: Number(f.get('day')) } : {}),
    }));
    if (ok) setOpen(false);
  }

  return (
    <section className="card space-y-3 p-4">
      <h2 className="heading text-base">Schedule</h2>
      <p className="text-xs text-muted">Runs on its own in the workspace time zone, {ws.timezone}, with the inputs and spending limit you set here.</p>
      {list.map((s) => (
        <div key={s.id} className="border-t border-line pt-2 text-sm">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1">{s.frequency === 'daily' ? 'Every day' : `Every ${DAYS[s.day ?? 0]}`} at {s.time}<span className="block text-xs text-muted">{s.active && s.nextRunAt ? `Next ${new Date(s.nextRunAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Switched off'} · up to {s.maxCredits} credits</span></span>
            {canWrite(ws) && <Button size="sm" variant="ghost" onClick={() => send(api.patch(`${base}/schedules/${s.id}`, { active: !s.active }))}>{s.active ? 'Pause' : 'Resume'}</Button>}
            {canWrite(ws) && <Button size="sm" variant="ghost" aria-label="Delete schedule" onClick={() => confirm('Delete this schedule?') && send(api.delete(`${base}/schedules/${s.id}`))}><Trash2 className="h-4 w-4" /></Button>}
          </div>
          {s.lastError && <p className="mt-1 text-xs text-danger">{s.lastError}</p>}
          {s.lastRunId && <Link href={`/dashboard/workflows/runs/${s.lastRunId}`} className="text-xs underline">Last run</Link>}
        </div>
      ))}
      {canWrite(ws) && !open && <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Add a schedule</Button>}
      {open && (
        <form onSubmit={add} className="space-y-3 border-t border-line pt-3">
          <Field label="How often" htmlFor="s-freq"><Select id="s-freq" value={frequency} onChange={(e) => setFrequency(e.target.value as 'daily' | 'weekly')}><option value="daily">Every day</option><option value="weekly">Every week</option></Select></Field>
          {frequency === 'weekly' && <Field label="Day" htmlFor="s-day"><Select id="s-day" name="day" defaultValue="1">{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</Select></Field>}
          <Field label="Time" htmlFor="s-time"><Input id="s-time" name="time" type="time" required defaultValue="09:00" /></Field>
          <Field label="Most each run may spend (credits)" htmlFor="s-max"><Input id="s-max" name="max" type="number" min={0} required /></Field>
          {def.inputs.map((i) => (i.type === 'text'
            ? <Field key={i.key} label={i.label} htmlFor={`s-${i.key}`}><Textarea id={`s-${i.key}`} rows={2} required value={values[i.key] ?? ''} onChange={(e) => setValues({ ...values, [i.key]: e.target.value })} /></Field>
            : (
              <div key={i.key}>
                <p className="mb-1 text-sm font-medium">{i.label}</p>
                <Button type="button" size="sm" variant="secondary" onClick={() => setPicking({ key: i.key, kind: i.type as LibraryFile['kind'] })}>{names[i.key] ?? `Choose ${i.type}`}</Button>
              </div>
            )))}
          {def.steps.some((s) => s.type === 'approval') && <Notice>Each run will still wait for your approval.</Notice>}
          <div className="flex gap-2"><Button type="submit" size="sm">Save schedule</Button><Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
        </form>
      )}
      <LibraryPicker workspaceId={ws.id} open={Boolean(picking)} onClose={() => setPicking(null)} kinds={picking ? [picking.kind] : undefined}
        onPick={([f]) => { if (f && picking) { setValues({ ...values, [picking.key]: f.id }); setNames({ ...names, [picking.key]: f.title ?? f.name ?? 'Chosen file' }); } }} />
    </section>
  );
}
