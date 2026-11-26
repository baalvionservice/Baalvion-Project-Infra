'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { action, apiMessage, field } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

interface Version { id: number; link: string; notes: string | null; status: string; feedback: string | null }

/** The work submitted on one accepted invitation: the creator submits, the brand reviews. */
export function Deliverables({ inviteId, as }: { inviteId: number; as: 'creator' | 'brand' }) {
  const [rows, setRows] = useState<Version[] | null>(null);
  const [error, setError] = useState('');
  const path = `/media/${as}/invites/${inviteId}/deliverables`;

  const load = useCallback(
    () => baalvion.get(path).then((res) => setRows(res.data.data), (err) => setError(apiMessage(err))),
    [path],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function run(request: () => Promise<unknown>) {
    try {
      await request();
      setError('');
      await load();
    } catch (err) {
      setError(apiMessage(err));
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    run(() => baalvion.post(path, { link: data.get('link'), notes: data.get('notes'), disclosure_confirmed: data.get('disclosure') === 'on' }));
  }

  function requestChanges(id: number) {
    const feedback = window.prompt('What should change?');
    if (feedback) run(() => baalvion.patch(`/media/brand/deliverables/${id}`, { status: 'changes_requested', feedback }));
  }

  const last = rows?.at(-1);
  const canSubmit = as === 'creator' && rows !== null && (!last || last.status === 'changes_requested');

  return (
    <div className="mt-3 rounded-xl border p-3 text-sm">
      <p className="font-semibold">Deliverables</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {rows?.length === 0 && <p className="text-slate-500">Nothing submitted yet.</p>}
      {rows?.map((v, index) => (
        <div key={v.id} className="mt-2">
          <p>
            Version {index + 1}: {v.status.replace('_', ' ')} ·{' '}
            <a href={v.link} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline">{v.link}</a>
          </p>
          {v.notes && <p className="text-slate-600">{v.notes}</p>}
          {v.feedback && <p className="text-amber-700">Feedback: {v.feedback}</p>}
          {as === 'brand' && v.status === 'submitted' && (
            <div className="mt-1 flex gap-4 font-semibold">
              <button type="button" className="text-emerald-700" onClick={() => window.confirm('Approve this work?') && run(() => baalvion.patch(`/media/brand/deliverables/${v.id}`, { status: 'approved' }))}>Approve</button>
              <button type="button" className="underline" onClick={() => requestChanges(v.id)}>Ask for changes</button>
            </div>
          )}
        </div>
      ))}
      {canSubmit && (
        <form onSubmit={submit} className="mt-3 space-y-2">
          <input name="link" type="url" required placeholder="https:// link to your draft or post" aria-label="Link to your work" className={field} />
          <input name="notes" maxLength={1000} placeholder="Notes (optional)" aria-label="Notes" className={field} />
          <label className="flex items-start gap-2">
            <input name="disclosure" type="checkbox" required className="mt-1" />
            <span>This content clearly says it is sponsored.</span>
          </label>
          <button className={action}>Submit work</button>
        </form>
      )}
    </div>
  );
}
