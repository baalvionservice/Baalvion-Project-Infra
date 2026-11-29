'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api/client';
import { useIdentity } from '@/lib/auth/identity';
import type { Job, Model, ModelParam } from '@/lib/types';
import { MODE_LABEL, TASK_LABEL, type Mode } from '@/lib/tasks';
import { PRICE_BASIS } from '@/lib/models';
import { credits as fmtCredits } from '@/lib/format';
import { Badge, Button, ButtonLink, ErrorState, Field, Input, LoadingState, Notice, PageHeader, Select, Textarea, cn } from '@/components/ui';
import { MediaPicker, type MediaValue } from './media-picker';

interface Candidate {
  modelId: string; name: string; provider: { id: string; name: string }; tier: string; credits: number | null; priceBasis: Model['priceBasis'];
  quality: { score: number | null; source: string | null }; seconds: { value: number | null; measured: boolean }; successRate: number | null;
  available: boolean; unavailableReason: string | null; excludedBecause: string | null; capabilities: { name: string; label: string }[];
}
interface Recommendation { mode: Mode; canGenerate: boolean; recommended: Candidate | null; explanation: string; notes: string[]; candidates: Candidate[] }

const MODE_HELP: Record<Mode, string> = {
  auto: 'Balances quality and price, plus speed and reliability once they are measured.',
  best_quality: 'The highest-ranked model that fits your budget.',
  lowest_cost: 'The cheapest model that supports every setting.',
};

export function SmartSelect() {
  const router = useRouter();
  const { status } = useIdentity();
  const signedIn = status === 'signed-in';
  const [models, setModels] = useState<Model[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [task, setTask] = useState('text_to_image');
  const [mode, setMode] = useState<Mode>('auto');
  const [budget, setBudget] = useState('');
  const [prompt, setPrompt] = useState('');
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [media, setMedia] = useState<Record<string, MediaValue | null>>({});
  const [result, setResult] = useState<Recommendation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'compare' | 'generate' | null>(null);

  useEffect(() => { api.get<Model[]>('/catalog/models').then((r) => (r.ok ? setModels(r.data) : setLoadError(r.error.message))); }, []);
  useEffect(() => {
    if (!signedIn) return;
    api.get<{ mode: Mode; maxCredits: number | null }>('/preferences').then((r) => {
      if (!r.ok) return;
      setMode(r.data.mode);
      setBudget(r.data.maxCredits ? String(r.data.maxCredits) : '');
    });
  }, [signedIn]);

  const tasks = useMemo(() => [...new Set((models ?? []).map((m) => m.task))], [models]);
  // The settings any model for this task understands; ones left empty are not sent.
  const fields = useMemo(() => {
    const map = new Map<string, ModelParam>();
    for (const m of (models ?? []).filter((x) => x.task === task)) {
      for (const p of m.params) {
        if (p.advanced) continue;
        const seen = map.get(p.name);
        map.set(p.name, seen?.values && p.values ? { ...seen, values: [...new Set([...seen.values, ...p.values])] } : seen ?? p);
      }
    }
    return [...map.values()];
  }, [models, task]);
  const promptField = fields.find((p) => p.name === 'prompt' || p.name === 'text');
  const mediaFields = fields.filter((p) => p.type === 'media');
  const otherFields = fields.filter((p) => p !== promptField && p.type !== 'media' && p.type !== 'bool' && p.type !== 'text');

  const params = () => {
    const out: Record<string, unknown> = {};
    if (promptField && prompt.trim()) out[promptField.name] = prompt.trim();
    for (const f of otherFields) {
      const v = extra[f.name];
      if (v) out[f.name] = f.type === 'enum' ? v : Number(v);
    }
    for (const f of mediaFields) {
      const v = media[f.name];
      if (v) out[f.name] = { type: v.type, id: v.id };
    }
    return out;
  };
  const request = () => ({ task, mode, maxCredits: budget ? Number(budget) : null, params: params() });

  const changeTask = (next: string) => { setTask(next); setExtra({}); setMedia({}); setResult(null); setError(null); };

  async function compare(e: React.FormEvent) {
    e.preventDefault();
    if (!signedIn) return router.push('/login?next=/create/auto');
    setBusy('compare');
    setError(null);
    const r = await api.post<Recommendation>('/models/select', request());
    setBusy(null);
    if (!r.ok) return setError(r.error.message);
    setResult(r.data);
  }

  async function generate() {
    setBusy('generate');
    setError(null);
    const r = await api.post<Job>('/generations', {
      modelId: 'auto', task, mode, ...(budget ? { maxCredits: Number(budget) } : {}), params: params(), idempotencyKey: crypto.randomUUID(),
    });
    setBusy(null);
    if (!r.ok) return setError(r.error.message);
    router.push(`/dashboard/history?job=${r.data.id}`);
  }

  if (loadError) return <ErrorState message={loadError} />;
  if (!models) return <LoadingState rows={4} />;

  return (
    <>
      <PageHeader eyebrow="Smart select" title="Choose a model for me" description="Say what you want done and what you are willing to spend. We compare every model that can do it and explain the choice." />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <form onSubmit={compare} className="card space-y-4 self-start p-5">
          <Field label="Task" htmlFor="task">
            <Select id="task" value={task} onChange={(e) => changeTask(e.target.value)}>
              {tasks.map((t) => <option key={t} value={t}>{TASK_LABEL[t] ?? t}</option>)}
            </Select>
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Mode</legend>
            <div className="grid grid-cols-3 gap-1">
              {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cn('focus-ring rounded-[3px] border px-2 py-2 text-xs font-medium', mode === m ? 'border-foreground bg-foreground text-ground' : 'border-line-strong hover:bg-surface-2')}>{MODE_LABEL[m]}</button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">{MODE_HELP[mode]}</p>
          </fieldset>
          <Field label="Most to spend (credits)" htmlFor="budget" hint="Empty means no limit.">
            <Input id="budget" type="number" min={1} value={budget} onChange={(e) => setBudget(e.target.value)} />
          </Field>
          {promptField && (
            <Field label={promptField.label} htmlFor="prompt"><Textarea id="prompt" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={promptField.max} /></Field>
          )}
          {mediaFields.map((f) => (
            <MediaPicker key={f.name} kind={f.media === 'audio' ? 'audio' : 'image'} label={f.label} signedIn={signedIn} value={media[f.name] ?? null} onChange={(v) => setMedia((s) => ({ ...s, [f.name]: v }))} />
          ))}
          {otherFields.map((f) => (
            <Field key={f.name} label={f.label} htmlFor={`f-${f.name}`}>
              {f.type === 'enum' ? (
                <Select id={`f-${f.name}`} value={extra[f.name] ?? ''} onChange={(e) => setExtra((s) => ({ ...s, [f.name]: e.target.value }))}>
                  <option value="">Model default</option>
                  {f.values?.map((v) => <option key={v} value={v}>{f.labels?.[v] ?? v}</option>)}
                </Select>
              ) : (
                <Input id={`f-${f.name}`} type="number" min={f.min} max={f.max} step={f.step ?? 1} placeholder="Model default" value={extra[f.name] ?? ''} onChange={(e) => setExtra((s) => ({ ...s, [f.name]: e.target.value }))} />
              )}
            </Field>
          ))}
          <Button type="submit" className="w-full" loading={busy === 'compare'}>{signedIn ? 'Compare models' : 'Sign in to compare'}</Button>
        </form>

        <div className="min-w-0 space-y-4">
          {error && <ErrorState title="Not done" message={error} />}
          {!result && !error && <div className="card p-6 text-sm text-muted">The comparison appears here: what each model costs, what it supports and why one is recommended.</div>}
          {result && (
            <>
              <div className="card p-5">
                <p className="eyebrow">{result.canGenerate ? 'Recommended' : 'Would recommend'}</p>
                <p className="heading mt-1 text-2xl">{result.recommended?.name ?? 'Nothing matches'}</p>
                <p className="mt-2 text-sm text-muted">{result.explanation}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {result.canGenerate && result.recommended && <Button onClick={generate} loading={busy === 'generate'}>Generate for up to {fmtCredits(result.recommended.credits ?? 0)}</Button>}
                  <ButtonLink href="/dashboard/settings#preferences" variant="secondary">Save my preferences</ButtonLink>
                </div>
              </div>
              {result.notes.length > 0 && <Notice>{result.notes.join(' ')}</Notice>}
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead><tr className="border-b border-line text-left text-xs text-muted">
                    <th className="px-4 py-3 font-medium">Model</th><th className="px-4 py-3 font-medium">Price</th><th className="px-4 py-3 font-medium">Tier</th>
                    <th className="px-4 py-3 font-medium">Benchmark</th><th className="px-4 py-3 font-medium">Time</th><th className="px-4 py-3 font-medium">Status</th>
                  </tr></thead>
                  <tbody>
                    {result.candidates.map((c) => (
                      <tr key={c.modelId} className={cn('border-b border-line align-top last:border-0', c.excludedBecause && 'text-muted')}>
                        <td className="px-4 py-3">
                          <Link href={`/models/${c.modelId}`} className="font-medium underline-offset-4 hover:underline">{c.name}</Link>
                          <span className="block text-xs text-muted">{c.provider.name} · {c.capabilities.map((p) => p.label).join(', ')}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums" title={PRICE_BASIS[c.priceBasis]}>{c.credits === null ? 'Not published' : fmtCredits(c.credits)}</td>
                        <td className="px-4 py-3 capitalize">{c.tier}</td>
                        <td className="px-4 py-3" title={c.quality.source ?? undefined}>{c.quality.score ?? 'No data'}</td>
                        <td className="whitespace-nowrap px-4 py-3">{c.seconds.measured ? `${c.seconds.value}s` : 'Not measured'}</td>
                        <td className="px-4 py-3">
                          {c.excludedBecause ? <span className="text-xs">Ruled out: {c.excludedBecause}</span>
                            : c.available ? <Badge tone="ok">Available</Badge> : <Badge tone="warn">Not connected yet</Badge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
