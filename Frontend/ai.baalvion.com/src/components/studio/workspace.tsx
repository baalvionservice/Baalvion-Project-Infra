'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Coins, Info, Sparkles, SlidersHorizontal } from 'lucide-react';
import { api } from '@/lib/api/client';
import { bff } from '@/lib/auth/session';
import { useIdentity } from '@/lib/auth/identity';
import { useWorkspaces } from '@/lib/workspaces';
import { BrandAssist } from './brand-assist';
import type { Category, Job, Model, Output } from '@/lib/types';
import { credits, unitLabel } from '@/lib/format';
import { Badge, Button, Dialog, EmptyState, ErrorState, LoadingState, Notice, Skeleton, cn, useToast } from '@/components/ui';
import { ParamForm, defaultsFor, toApiParams, type ParamValues } from './param-form';
import type { MediaValue } from './media-picker';
import { JobCard } from './job-card';
import { ProjectDialog } from './project-dialog';
import { families } from '@/lib/models';
import { useJobs } from './use-jobs';

const TASK_LABEL: Record<string, string> = {
  text_to_image: 'Text to image', image_to_image: 'Image to image', inpaint: 'Inpaint', upscale: 'Upscale', remove_background: 'Remove background',
  text_to_video: 'Text to video', image_to_video: 'Image to video', text_to_speech: 'Text to speech', transcribe: 'Transcribe', sound_effect: 'Sound effects',
  image_to_3d: 'Image to 3D',
};

const UNAVAILABLE: Record<string, string> = {
  provider_not_configured: 'This model is not connected yet. It will be available shortly.',
  unpriced: 'This model is not priced yet.',
  disabled: 'This model is switched off.',
};
const NOT_YET = 'This model is not available yet.';

function initialValues(model: Model, params: URLSearchParams, carry: ParamValues = {}): ParamValues {
  const v: ParamValues = { ...defaultsFor(model.params) };
  for (const p of model.params) {
    if (carry[p.name] !== undefined && p.type !== 'media') v[p.name] = carry[p.name];
    const q = params.get(p.name);
    if (q === null) continue;
    if (p.type === 'media') {
      const [type, id] = q.split(':');
      if ((type === 'output' || type === 'upload') && id) v[p.name] = { type, id, label: 'From your history' } as MediaValue;
    } else if (p.type === 'text' || (p.type === 'enum' && p.values?.includes(q))) v[p.name] = q;
    else if (p.type === 'int' || p.type === 'number') v[p.name] = Number(q);
    else if (p.type === 'bool') v[p.name] = q === 'true';
  }
  return v;
}

// The service lets one person run this many at once.
const MAX_BATCH = 5;

export function Workspace({ category }: { category: Category }) {
  const router = useRouter();
  const search = useSearchParams();
  const toast = useToast();
  const { status, me, refresh } = useIdentity();
  const signedIn = status === 'signed-in';
  const { workspaces } = useWorkspaces();
  // Whose credits pay: empty means your own; a team means its owner's, within your limit.
  const [team, setTeam] = useState('');
  const teams = (workspaces ?? []).filter((w) => w.kind === 'team' && w.role !== 'viewer');

  const [all, setAll] = useState<Model[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modelId, setModelId] = useState<string | null>(null);
  // Empty = let Baalvion choose the provider.
  const [provider, setProvider] = useState('');
  const [values, setValues] = useState<ParamValues>({});
  const [advanced, setAdvanced] = useState(false);
  const [estimate, setEstimate] = useState<{ credits: number } | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ code: string; message: string } | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [projectFor, setProjectFor] = useState<string | null>(null);
  const [reuse, setReuse] = useState<Output | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  // One generation for each line of the prompt.
  const [batch, setBatch] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  const { jobs, loading: jobsLoading, error: jobsError, prepend, replace, removeOutput } = useJobs(category, signedIn);

  useEffect(() => {
    api.get<Model[]>('/catalog/models').then((r) => (r.ok ? setAll(r.data) : setLoadError(r.error.message)));
  }, []);

  const models = useMemo(() => (all ?? []).filter((m) => m.category === category), [all, category]);
  const model = models.find((m) => m.id === modelId) ?? null;
  const offeredBy = useMemo(() => (model ? models.filter((m) => m.family === model.family) : []), [models, model]);
  // What the request names: the family when Baalvion chooses, the exact listing when pinned.
  const target = model ? (provider ? { modelId: model.family, provider } : { modelId: offeredBy.length > 1 ? model.family : model.id }) : null;

  useEffect(() => {
    if (!models.length || modelId) return;
    const task = search.get('task');
    const asked = models.find((m) => m.id === search.get('model'));
    // A link to one provider's listing pins that provider.
    if (asked && asked.id !== asked.family) setProvider(asked.provider.id);
    const pick = asked
      ?? models.find((m) => m.task === task && m.available) ?? models.find((m) => m.task === task)
      ?? models.find((m) => m.available) ?? models[0]!;
    setModelId(pick.id);
    setValues(initialValues(pick, search));
  }, [models, modelId, search]);

  useEffect(() => {
    if (!signedIn) return;
    api.get<string[]>('/favorites/ids').then((r) => r.ok && setFavorites(new Set(r.data)));
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn) return;
    api.get<{ prompt: string }[]>(`/prompts?category=${category}`).then((r) => r.ok && setRecent(r.data.map((x) => x.prompt)));
  }, [signedIn, category, jobs.length]);

  const hasPrompt = Boolean(model?.params.some((p) => p.name === 'prompt'));
  const lines = batch && hasPrompt ? String(values.prompt ?? '').split('\n').map((l) => l.trim()).filter(Boolean) : [];

  const switchModel = (m: Model) => {
    setProvider('');
    setModelId(m.id);
    setValues(initialValues(m, new URLSearchParams(), values));
    setPickerOpen(false);
    setSubmitError(null);
  };

  const missing = useMemo(() => (model ? model.params.filter((p) => p.required && (values[p.name] === undefined || values[p.name] === null || values[p.name] === '')) : []), [model, values]);
  const apiParams = useMemo(() => (model ? toApiParams(model.params, values) : {}), [model, values]);
  const paramsKey = JSON.stringify(apiParams) + (provider || '');

  useEffect(() => {
    setEstimate(null);
    if (!signedIn || !model?.available || missing.length) return;
    setEstimating(true);
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const r = await api.post<{ credits: number }>('/generations/estimate', { ...target, params: apiParams }, { signal: ctrl.signal });
      if (r.ok) setEstimate({ credits: r.data.credits });
      setEstimating(false);
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); setEstimating(false); };
    // paramsKey captures apiParams by value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, model?.id, model?.available, missing.length, paramsKey]);

  const submit = useCallback(async (ref: { modelId: string; provider?: string }, params: Record<string, unknown>) => {
    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent(`/create/${category}?model=${ref.modelId}`)}`);
      return false;
    }
    setSubmitting(true);
    setSubmitError(null);
    const r = await api.post<Job>('/generations', { ...ref, params, ...(team ? { workspaceId: team } : {}), idempotencyKey: crypto.randomUUID() });
    setSubmitting(false);
    if (!r.ok) {
      setSubmitError({ code: r.error.code, message: r.error.message });
      return false;
    }
    prepend(r.data);
    void refresh();
    return true;
  }, [signedIn, router, category, prepend, refresh, team]);

  const generate = async () => {
    if (!target) return;
    if (!batch || lines.length < 2) return void submit(target, apiParams);
    if (lines.length > MAX_BATCH) return setSubmitError({ code: 'BATCH', message: `Up to ${MAX_BATCH} lines at a time: that is how many can run at once.` });
    // One at a time, so the first problem stops the rest.
    for (const [i, prompt] of lines.entries()) {
      const started = await submit(target, { ...apiParams, prompt });
      if (!started) {
        if (i > 0) toast('error', `${i} of ${lines.length} started before it stopped.`);
        return;
      }
    }
    toast('ok', `${lines.length} generations started`);
  };

  const regenerate = (job: Job) => {
    const m = (all ?? []).find((x) => x.id === job.model.id);
    if (!m) return toast('error', 'That model is no longer available.');
    const params = { ...job.params };
    delete params.seed;
    // The same provider again: another one may not support every setting.
    void submit({ modelId: m.family, provider: job.provider.id }, params);
  };

  const cancel = async (job: Job) => {
    const r = await api.post<Job>(`/generations/${job.id}/cancel`);
    if (!r.ok) return toast('error', r.error.message);
    replace(r.data);
    void refresh();
    toast('ok', 'Cancelled. Your credits are back.');
  };

  const favorite = async (id: string, on: boolean) => {
    setFavorites((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    const r = on ? await api.put(`/favorites/${id}`) : await api.delete(`/favorites/${id}`);
    if (!r.ok) {
      setFavorites((s) => { const n = new Set(s); if (on) n.delete(id); else n.add(id); return n; });
      toast('error', r.error.message);
    }
  };

  const reuseTargets = useMemo(() => (all ?? []).filter((m) => m.available && m.params.some((p) => p.type === 'media' && p.media === 'image' && p.name === 'image')), [all]);

  const resend = async () => {
    const r = await bff('/auth/resend-verification', {});
    toast(r.ok ? 'ok' : 'error', r.ok ? 'Verification email sent. Check your inbox.' : r.message ?? 'Could not send the email.');
  };

  const balance = me?.credits.available ?? null;
  // A team is paid from its owner's balance, which members do not see.
  const short = !team && estimate && balance !== null && estimate.credits * Math.max(1, lines.length) > balance;
  const unverified = signedIn && me?.emailVerified === false;
  const groups = useMemo(() => {
    const g = new Map<string, Model[]>();
    for (const { primary } of families(models)) g.set(primary.task, [...(g.get(primary.task) ?? []), primary]);
    return [...g.entries()];
  }, [models]);

  if (loadError) return <div className="p-6"><ErrorState message={loadError} /></div>;

  return (
    <div className="grid min-h-[calc(100vh-4rem)] grid-cols-1 lg:grid-cols-[25rem_1fr]">
      <aside className="border-b border-line bg-surface/50 lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="space-y-6 p-5">
          {!all ? <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-32" /><Skeleton className="h-10" /></div> : !model ? (
            <EmptyState title="No models here yet" body="Models for this category will appear once they are switched on." />
          ) : (
            <>
              <div>
                <p className="mb-1.5 text-sm font-medium">Model</p>
                <button type="button" onClick={() => setPickerOpen(true)} className="focus-ring flex w-full items-center gap-3 rounded-[3px] border border-line bg-surface px-3.5 py-3 text-left hover:border-line-strong">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate text-sm font-medium">{model.name}{!model.available && <Badge tone="warn">Unavailable</Badge>}</p>
                    <p className="truncate text-xs text-muted">{TASK_LABEL[model.task] ?? model.task}{offeredBy.length > 1 ? ` · ${offeredBy.length} providers` : ` · ${model.provider.name}`}</p>
                  </div>
                  <ChevronDown className="h-4 w-4 text-muted" />
                </button>
              </div>

              {offeredBy.length > 1 && (
                <label className="block text-sm font-medium">Provider
                  <select value={provider} className="focus-ring mt-1.5 h-10 w-full border border-line-strong bg-surface px-3 text-sm font-normal"
                    onChange={(e) => {
                      const id = e.target.value;
                      setProvider(id);
                      const next = id ? offeredBy.find((m) => m.provider.id === id) : families(offeredBy)[0]?.primary;
                      if (next) { setModelId(next.id); setValues(initialValues(next, new URLSearchParams(), values)); }
                    }}>
                    <option value="">Automatic</option>
                    {offeredBy.map((m) => <option key={m.id} value={m.provider.id}>{m.provider.name}{m.available ? '' : ' (not yet available)'}</option>)}
                  </select>
                </label>
              )}
              {!model.available && model.unavailableReason && <Notice tone="warn">{UNAVAILABLE[model.unavailableReason] ?? NOT_YET}</Notice>}
              {model.commercialUse !== 'permitted' && <Notice tone="warn">Commercial use of this model&apos;s output is {model.commercialUse === 'restricted' ? 'restricted by its licence' : 'not yet confirmed'}.</Notice>}

              {signedIn && model.category !== 'audio' && model.params.some((p) => p.name === 'prompt') && (
                <BrandAssist prompt={String(values.prompt ?? '')} onPrompt={(next) => setValues((s) => ({ ...s, prompt: next }))} />
              )}

              {signedIn && hasPrompt && recent.length > 0 && (
                <select aria-label="Reuse an earlier prompt" value="" onChange={(e) => { const p = recent[Number(e.target.value)]; if (p) setValues((s) => ({ ...s, prompt: p })); }} className="focus-ring h-9 w-full border border-line-strong bg-surface px-2 text-sm text-muted">
                  <option value="">Earlier prompts…</option>
                  {recent.map((p, i) => <option key={p} value={i}>{p.length > 90 ? `${p.slice(0, 90)}…` : p}</option>)}
                </select>
              )}

              <ParamForm params={model.params} values={values} onChange={(n, v) => setValues((s) => ({ ...s, [n]: v }))} signedIn={signedIn} showAdvanced={advanced} />

              {signedIn && hasPrompt && (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={batch} onChange={(e) => setBatch(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[hsl(var(--accent))]" />
                  <span>Batch: one result for each line of the prompt<span className="block text-xs text-muted">{batch ? `${lines.length || 0} of up to ${MAX_BATCH} lines. Each is charged separately.` : ''}</span></span>
                </label>
              )}

              {model.params.some((p) => p.advanced) && (
                <button type="button" onClick={() => setAdvanced((a) => !a)} className="focus-ring flex items-center gap-1.5 rounded-md text-xs text-muted hover:text-foreground">
                  <SlidersHorizontal className="h-3.5 w-3.5" /> {advanced ? 'Hide' : 'Show'} advanced settings
                </button>
              )}
            </>
          )}
        </div>

        {model && (
          <div className="sticky bottom-0 border-t border-line bg-surface/95 p-5 backdrop-blur">
            <div className="mb-3 flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 text-muted"><Coins className="h-4 w-4 text-accent" />Cost</span>
              <span className="tabular-nums">
                {!signedIn ? (model.pricing?.creditsPerUnit ? `${model.pricing.creditsPerUnit} ${unitLabel[model.pricing.unit]}` : '—')
                  : estimating ? <Skeleton className="inline-block h-4 w-16 align-middle" />
                  : estimate && lines.length > 1 ? <span className="font-medium">about {credits(estimate.credits * lines.length)} for {lines.length}</span>
                  : estimate ? <><span className="font-medium">{credits(estimate.credits)}</span>{balance !== null && <span className="text-muted"> of {balance.toLocaleString('en-IN')}</span>}</>
                  : missing.length ? <span className="text-muted">Fill in {missing.map((m) => m.label.toLowerCase()).join(', ')}</span> : '—'}
              </span>
            </div>
            {teams.length > 0 && (
              <label className="mb-3 flex items-center justify-between gap-3 text-sm text-muted">Pay with
                <select value={team} onChange={(e) => setTeam(e.target.value)} className="focus-ring h-9 border border-line-strong bg-surface px-2 text-sm text-foreground">
                  <option value="">My credits</option>
                  {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            )}
            {unverified ? (
              <Notice tone="warn">Verify your email to start generating. <button type="button" onClick={resend} className="underline underline-offset-2">Resend the link</button></Notice>
            ) : (
              <Button className="w-full" size="lg" onClick={generate} loading={submitting} disabled={status === 'loading' || !model.available || (signedIn && missing.length > 0) || Boolean(short)}>
                <Sparkles className="h-4 w-4" /> {status === 'signed-out' ? 'Sign in to generate' : lines.length > 1 ? `Generate ${lines.length}` : 'Generate'}
              </Button>
            )}
            {short && <p className="mt-2 text-center text-xs text-warn">Not enough credits. <Link href="/dashboard/billing" className="underline">Top up</Link></p>}
            {submitError && (
              <div className="mt-3">
                <ErrorState title="Not started" message={submitError.message} action={submitError.code === 'INSUFFICIENT_CREDITS' ? <Link href="/dashboard/billing" className="text-sm text-foreground underline">Get more credits</Link> : undefined} />
              </div>
            )}
          </div>
        )}
      </aside>

      <section className="p-5 sm:p-8" aria-label="Results">
        {!signedIn && status !== 'loading' ? (
          <EmptyState icon={<Sparkles className="h-5 w-5" />} title="Your results will appear here" body="Create a free account to generate. Verified accounts get monthly credits on the Free plan." action={<Link href="/register" className="text-sm font-medium text-accent underline-offset-4 hover:underline">Create a free account</Link>} />
        ) : jobsLoading || status === 'loading' ? <LoadingState label="Loading your results" rows={2} />
          : jobsError ? <ErrorState message={jobsError} />
          : jobs.length === 0 ? (
            <EmptyState icon={<Sparkles className="h-5 w-5" />} title="Nothing here yet" body="Set up your generation on the left and press Generate. Results are saved to your history automatically." />
          ) : (
            <div className="mx-auto max-w-4xl space-y-4">
              {jobs.map((j) => (
                <JobCard key={j.id} job={j} favorites={favorites} onFavorite={favorite} onProject={setProjectFor}
                  onReuse={reuseTargets.length ? setReuse : undefined} onRegenerate={regenerate} onDeleted={removeOutput} onCancel={cancel} />
              ))}
            </div>
          )}
      </section>

      <Dialog open={pickerOpen} onClose={() => setPickerOpen(false)} title="Choose a model" wide>
        <div className="space-y-6">
          {groups.map(([task, list]) => (
            <div key={task}>
              <p className="eyebrow mb-2">{TASK_LABEL[task] ?? task}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {list.map((m) => (
                  <button key={m.id} type="button" onClick={() => switchModel(m)} className={cn('focus-ring rounded-[3px] border p-3.5 text-left transition-colors', m.family === model?.family ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong')}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{m.name}</p>
                      {!m.available ? <Badge tone="warn">Unavailable</Badge> : m.pricing?.creditsPerUnit ? <span className="text-xs text-muted tabular-nums">{m.pricing.creditsPerUnit} {unitLabel[m.pricing.unit]}</span> : null}
                    </div>
                    <p className="mt-1 text-xs text-muted">{m.description}</p>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="flex items-center gap-1.5 text-xs text-muted"><Info className="h-3.5 w-3.5" /> Prices are in credits and include everything; there are no extra fees per generation.</p>
        </div>
      </Dialog>

      <Dialog open={Boolean(reuse)} onClose={() => setReuse(null)} title="Use this image with…">
        <div className="grid gap-2">
          {reuseTargets.map((m) => (
            <button key={m.id} type="button" onClick={() => { const id = reuse!.id; setReuse(null); router.push(`/create/${m.category}?model=${m.id}&image=output:${id}`); if (m.category === category) { setModelId(null); } }}
              className="focus-ring flex items-center justify-between rounded-[3px] border border-line p-3 text-left hover:border-line-strong">
              <span><span className="block text-sm font-medium">{TASK_LABEL[m.task] ?? m.task}</span><span className="text-xs text-muted">{m.name}</span></span>
              <Badge>{m.category}</Badge>
            </button>
          ))}
        </div>
      </Dialog>

      <ProjectDialog outputId={projectFor} onClose={() => setProjectFor(null)} />
    </div>
  );
}
