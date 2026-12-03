'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import type { Job, ModelParam } from '@/lib/types';
import { ACTIVE_STATUSES } from '@/lib/types';
import { ParamForm, defaultsFor, toApiParams, type ParamValues } from '@/components/studio/param-form';
import { Button, ErrorState, Notice } from '@/components/ui';

// Runs one real generation as staff. A success marks the model verified.
export function ModelTest({ modelId, params, onDone }: { modelId: string; params: ModelParam[]; onDone: () => void }) {
  const [values, setValues] = useState<ParamValues>(() => {
    const v = defaultsFor(params);
    if (params.some((p) => p.name === 'prompt')) v.prompt = 'a red lighthouse on a cliff at sunrise, photograph';
    return v;
  });
  const [job, setJob] = useState<Job | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!job || !ACTIVE_STATUSES.includes(job.status)) return;
    const t = setTimeout(async () => {
      const r = await api.get<Job>(`/generations/${job.id}`);
      if (r.ok) { setJob(r.data); if (!ACTIVE_STATUSES.includes(r.data.status)) onDone(); }
    }, 3000);
    return () => clearTimeout(t);
  }, [job, onDone]);

  async function run() {
    setBusy(true);
    setError(null);
    const r = await api.post<Job>(`/admin/models/${modelId}/test`, { params: toApiParams(params, values) });
    setBusy(false);
    if (!r.ok) return setError(Object.entries(r.error.details).map(([k, v]) => `${k}: ${[v].flat().join(' ')}`).join('; ') || r.error.message);
    setJob(r.data);
  }

  return (
    <div className="space-y-4">
      <Notice tone="warn">This calls the real provider and is billed to the company. No credits are taken from anyone.</Notice>
      {!job && <ParamForm params={params} values={values} onChange={(n, v) => setValues((s) => ({ ...s, [n]: v }))} signedIn showAdvanced={false} />}
      {error && <ErrorState title="Not started" message={error} />}
      {!job ? <Button onClick={run} loading={busy}>Run verification</Button> : (
        <div className="space-y-3 text-sm">
          <p>Status: <strong>{job.status}</strong>{ACTIVE_STATUSES.includes(job.status) && ' (this page updates itself; the worker must be running)'}</p>
          {job.error && <ErrorState title={job.error.code} message={job.error.message} />}
          {job.status === 'succeeded' && <Notice tone="ok">The model is now verified. Check the output below before switching it on for customers.</Notice>}
          {job.outputs.map((o) => (o.url && o.kind === 'image' ? <img key={o.id} src={o.url} alt="Verification output" className="max-h-80 border border-line" />
            : o.url ? <a key={o.id} href={o.downloadUrl} className="underline">Download {o.kind}</a> : <p key={o.id} className="whitespace-pre-wrap">{o.text}</p>))}
        </div>
      )}
    </div>
  );
}
