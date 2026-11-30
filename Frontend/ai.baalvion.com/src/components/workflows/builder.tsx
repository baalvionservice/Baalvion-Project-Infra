'use client';

import { ArrowDown, ArrowUp, AudioLines, BadgeCheck, CalendarClock, FolderDown, Megaphone, PenLine, Plus, Scissors, Send, Sparkles, Trash2, Type, X } from 'lucide-react';
import type { Model } from '@/lib/types';
import type { Account, Brand, Platform, Queue } from '@/lib/studio-types';
import { available, STEP_LABEL, type Condition, type Definition, type Input as WorkflowInput, type Step, type StepConfig, type StepType } from '@/lib/workflow-types';
import { MODE_LABEL, TASK_LABEL } from '@/lib/tasks';
import { Button, Field, Input, Select, Textarea, cn } from '@/components/ui';

const ICON: Record<StepType, typeof Sparkles> = { generate: Sparkles, write: PenLine, text: Type, approval: BadgeCheck, save_to_library: FolderDown, video_clips: Scissors, extract_audio: AudioLines, create_post: Megaphone, queue_post: CalendarClock, publish_post: Send };

const WRITE_ACTIONS = [['caption', 'Caption'], ['title', 'Title'], ['description', 'Description'], ['hashtags', 'Hashtags'], ['variations', 'Rewrite'], ['translate', 'Translation'], ['thumbnail_text', 'Thumbnail headline'], ['prompt', 'Better prompt']] as const;
const CONDITION_LABEL: Record<Condition['op'], string> = { contains: 'contains', not_contains: 'does not contain', equals: 'is exactly', empty: 'is empty', not_empty: 'is not empty' };

const DEFAULTS: Partial<Record<StepType, StepConfig>> = {
  generate: { model: 'auto', task: 'text_to_image', mode: 'auto', prompt: '' },
  write: { action: 'caption', input: '' },
  video_clips: { count: 3, seconds: 30, aspect: '9:16' },
  create_post: { title: '', body: '', platforms: [], media: [] },
  publish_post: { delayMinutes: 60 },
};

const nextKey = (taken: string[], stem: string) => { let n = 1; while (taken.includes(`${stem}${n}`)) n += 1; return `${stem}${n}`; };

export interface BuilderData { models: Model[]; brands: Brand[]; platforms: Platform[]; queues: Queue[]; accounts: Account[] }

function StepFields({ step, index, def, data, set }: { step: Step; index: number; def: Definition; data: BuilderData; set: (c: StepConfig) => void }) {
  const c = step.config;
  const refs = available(def, index, data.models);
  const media = refs.filter((r) => r.kind === 'media');
  const texts = refs.filter((r) => r.kind === 'text');
  const posts = refs.filter((r) => r.kind === 'post');
  const id = (n: string) => `${step.key}-${n}`;
  const patch = (p: Partial<StepConfig>) => set({ ...c, ...p });

  // Insert buttons spare the user from typing {{ }} references by hand.
  const insert = (field: 'prompt' | 'template' | 'title' | 'body' | 'input') => texts.length > 0 && (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {texts.map((t) => <button key={t.ref} type="button" className="focus-ring border border-line px-2 py-1 text-xs hover:bg-surface-2" onClick={() => patch({ [field]: `${c[field] ?? ''}{{${t.ref}}}` })}>+ {t.label}</button>)}
    </div>
  );

  if (step.type === 'generate') {
    const tasks = [...new Set(data.models.map((m) => m.task))];
    const auto = c.model === 'auto';
    const pool = auto ? data.models.filter((m) => m.task === c.task) : data.models.filter((m) => m.id === c.model);
    const params = pool.flatMap((m) => m.params);
    const wantsPrompt = params.some((p) => p.name === 'prompt');
    const mediaParams = [...new Map(params.filter((p) => p.type === 'media').map((p) => [p.name, p])).values()];
    const chosen = (c.media ?? {}) as Record<string, string>;
    return (
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Model" htmlFor={id('model')}>
            <Select id={id('model')} value={c.model ?? 'auto'} onChange={(e) => set(e.target.value === 'auto' ? { model: 'auto', task: tasks[0], mode: 'auto', prompt: c.prompt } : { model: e.target.value, prompt: c.prompt })}>
              <option value="auto">Choose for me</option>
              {data.models.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.provider.name})</option>)}
            </Select>
          </Field>
          {auto && (
            <>
              <Field label="Task" htmlFor={id('task')}><Select id={id('task')} value={c.task ?? ''} onChange={(e) => patch({ task: e.target.value, media: {} })}>{tasks.map((t) => <option key={t} value={t}>{TASK_LABEL[t] ?? t}</option>)}</Select></Field>
              <Field label="Mode" htmlFor={id('mode')}><Select id={id('mode')} value={c.mode ?? 'auto'} onChange={(e) => patch({ mode: e.target.value })}>{Object.entries(MODE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            </>
          )}
        </div>
        {wantsPrompt && <div><Field label="Prompt" htmlFor={id('prompt')}><Textarea id={id('prompt')} rows={2} value={c.prompt ?? ''} onChange={(e) => patch({ prompt: e.target.value })} /></Field>{insert('prompt')}</div>}
        {mediaParams.map((p) => (
          <Field key={p.name} label={`${p.label}${p.required ? '' : ' (optional)'}`} htmlFor={id(p.name)}>
            <Select id={id(p.name)} value={chosen[p.name] ?? ''} onChange={(e) => { const next = { ...chosen }; if (e.target.value) next[p.name] = e.target.value; else delete next[p.name]; patch({ media: next }); }}>
              <option value="">Choose a file source</option>{media.map((r) => <option key={r.ref} value={r.ref}>{r.label}</option>)}
            </Select>
          </Field>
        ))}
      </div>
    );
  }
  const source = (label: string) => <Field label={label} htmlFor={id('from')}><Select id={id('from')} value={c.from ?? ''} onChange={(e) => patch({ from: e.target.value })}><option value="">Choose</option>{media.map((r) => <option key={r.ref} value={r.ref}>{r.label}</option>)}</Select></Field>;
  const postSource = <Field label="Post from" htmlFor={id('post')}><Select id={id('post')} value={c.post ?? ''} onChange={(e) => patch({ post: e.target.value })}><option value="">Choose</option>{posts.map((r) => <option key={r.ref} value={r.ref}>{r.label}</option>)}</Select></Field>;

  if (step.type === 'write') {
    return (
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Write" htmlFor={id('action')}><Select id={id('action')} value={c.action ?? 'caption'} onChange={(e) => patch({ action: e.target.value })}>{WRITE_ACTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          <Field label={c.action === 'translate' ? 'Translate into' : 'Language (optional)'} htmlFor={id('language')}><Input id={id('language')} value={c.language ?? ''} maxLength={40} onChange={(e) => patch({ language: e.target.value || undefined })} /></Field>
          <Field label="For platform (optional)" htmlFor={id('platform')}><Select id={id('platform')} value={c.platform ?? ''} onChange={(e) => patch({ platform: e.target.value || undefined })}><option value="">Any</option>{data.platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          {data.brands.length > 0 && <Field label="Brand" htmlFor={id('brand')}><Select id={id('brand')} value={c.brandId ?? ''} onChange={(e) => patch({ brandId: e.target.value || undefined })}><option value="">None</option>{data.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>}
        </div>
        <div><Field label="About" htmlFor={id('input')}><Textarea id={id('input')} rows={2} value={c.input ?? ''} onChange={(e) => patch({ input: e.target.value })} /></Field>{insert('input')}</div>
      </div>
    );
  }
  if (step.type === 'video_clips') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {source('Video from')}
        <Field label="Shape" htmlFor={id('aspect')}><Select id={id('aspect')} value={c.aspect ?? 'original'} onChange={(e) => patch({ aspect: e.target.value })}><option value="original">As it is</option><option value="9:16">Tall 9:16</option><option value="1:1">Square 1:1</option><option value="16:9">Wide 16:9</option></Select></Field>
        <Field label="How many clips" htmlFor={id('count')} hint="Spread evenly over the video."><Input id={id('count')} type="number" min={1} max={10} value={c.count ?? 3} onChange={(e) => patch({ count: Number(e.target.value) })} /></Field>
        <Field label="Seconds each" htmlFor={id('seconds')}><Input id={id('seconds')} type="number" min={1} max={180} value={c.seconds ?? 30} onChange={(e) => patch({ seconds: Number(e.target.value) })} /></Field>
      </div>
    );
  }
  if (step.type === 'extract_audio') return source('Video from');
  if (step.type === 'publish_post') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {postSource}
        <Field label="Publish this many minutes later" htmlFor={id('delay')} hint="Connected accounts are sent automatically; you are asked to publish the rest."><Input id={id('delay')} type="number" min={1} max={43200} value={c.delayMinutes ?? 60} onChange={(e) => patch({ delayMinutes: Number(e.target.value) })} /></Field>
      </div>
    );
  }
  if (step.type === 'text') return <div><Field label="Text" htmlFor={id('template')}><Textarea id={id('template')} rows={3} value={c.template ?? ''} onChange={(e) => patch({ template: e.target.value })} /></Field>{insert('template')}</div>;
  if (step.type === 'approval') return <Field label="What should be checked" htmlFor={id('message')}><Input id={id('message')} value={c.message ?? ''} onChange={(e) => patch({ message: e.target.value })} maxLength={300} /></Field>;
  if (step.type === 'save_to_library') return <Field label="Save the file from" htmlFor={id('from')}><Select id={id('from')} value={c.from ?? ''} onChange={(e) => patch({ from: e.target.value })}><option value="">Choose</option>{media.map((r) => <option key={r.ref} value={r.ref}>{r.label}</option>)}</Select></Field>;
  if (step.type === 'queue_post') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Post from" htmlFor={id('post')}><Select id={id('post')} value={c.post ?? ''} onChange={(e) => patch({ post: e.target.value })}><option value="">Choose</option>{posts.map((r) => <option key={r.ref} value={r.ref}>{r.label}</option>)}</Select></Field>
        <Field label="Queue" htmlFor={id('queue')} hint={data.queues.length ? undefined : 'Create a queue under Accounts & queues first.'}><Select id={id('queue')} value={c.queueId ?? ''} onChange={(e) => patch({ queueId: e.target.value })}><option value="">Choose</option>{data.queues.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</Select></Field>
      </div>
    );
  }
  const refsUsed = (c.media ?? []) as string[];
  return (
    <div className="space-y-3">
      <div><Field label="Post title" htmlFor={id('title')}><Input id={id('title')} value={c.title ?? ''} onChange={(e) => patch({ title: e.target.value })} /></Field>{insert('title')}</div>
      <div><Field label="Caption" htmlFor={id('body')}><Textarea id={id('body')} rows={3} value={c.body ?? ''} onChange={(e) => patch({ body: e.target.value })} /></Field>{insert('body')}</div>
      {media.length > 0 && (
        <fieldset><legend className="mb-1 text-sm font-medium">Attach files from</legend>
          <div className="flex flex-wrap gap-3 text-sm">{media.map((r) => <label key={r.ref} className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[hsl(var(--accent))]" checked={refsUsed.includes(r.ref)} onChange={(e) => patch({ media: e.target.checked ? [...refsUsed, r.ref] : refsUsed.filter((x) => x !== r.ref) })} />{r.label}</label>)}</div>
        </fieldset>
      )}
      <fieldset><legend className="mb-1 text-sm font-medium">Platforms</legend>
        <div className="flex flex-wrap gap-3 text-sm">{data.platforms.map((p) => <label key={p.id} className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[hsl(var(--accent))]" checked={c.platforms?.includes(p.id) ?? false} onChange={(e) => patch({ platforms: e.target.checked ? [...(c.platforms ?? []), p.id] : (c.platforms ?? []).filter((x) => x !== p.id) })} />{p.name}</label>)}</div>
      </fieldset>
      {data.accounts.some((a) => a.connected) && (
        <fieldset><legend className="mb-1 text-sm font-medium">Publish with these connected accounts</legend>
          <div className="flex flex-wrap gap-3 text-sm">{data.accounts.filter((a) => a.connected).map((a) => <label key={a.id} className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[hsl(var(--accent))]" checked={c.accounts?.includes(a.id) ?? false} onChange={(e) => patch({ accounts: e.target.checked ? [...(c.accounts ?? []), a.id] : (c.accounts ?? []).filter((x) => x !== a.id) })} />{data.platforms.find((p) => p.id === a.platform)?.name} @{a.handle}</label>)}</div>
        </fieldset>
      )}
      {data.brands.length > 0 && <Field label="Brand" htmlFor={id('brand')}><Select id={id('brand')} value={c.brandId ?? ''} onChange={(e) => patch({ brandId: e.target.value || undefined })}><option value="">None</option>{data.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>}
    </div>
  );
}

// "Only run this step if ..." Two steps with opposite conditions make an either/or.
function ConditionFields({ step, index, def, data, onChange }: { step: Step; index: number; def: Definition; data: BuilderData; onChange: (w: Condition | null) => void }) {
  const texts = available(def, index, data.models).filter((r) => r.kind === 'text');
  if (!texts.length) return null;
  const w = step.when;
  if (!w) return <Button type="button" variant="ghost" size="sm" className="mt-3" onClick={() => onChange({ ref: texts[0]!.ref, op: 'contains', value: '' })}>Add a condition</Button>;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm">
      <span className="text-muted">Only if</span>
      <Select aria-label="Condition looks at" value={w.ref} className="h-9 w-48" onChange={(e) => onChange({ ...w, ref: e.target.value })}>{texts.map((t) => <option key={t.ref} value={t.ref}>{t.label}</option>)}</Select>
      <Select aria-label="Comparison" value={w.op} className="h-9 w-44" onChange={(e) => onChange({ ...w, op: e.target.value as Condition['op'] })}>{Object.entries(CONDITION_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
      {w.op !== 'empty' && w.op !== 'not_empty' && <Input aria-label="Compare with" value={w.value ?? ''} maxLength={200} className="h-9 w-40" onChange={(e) => onChange({ ...w, value: e.target.value })} />}
      <Button type="button" variant="ghost" size="sm" aria-label="Remove condition" onClick={() => onChange(null)}><X className="h-4 w-4" /></Button>
    </div>
  );
}

const Connector = () => <div aria-hidden className="mx-auto h-6 w-px bg-line-strong" />;

export function Builder({ def, onChange, data, readOnly }: { def: Definition; onChange: (d: Definition) => void; data: BuilderData; readOnly: boolean }) {
  const setStep = (i: number, s: Step) => onChange({ ...def, steps: def.steps.map((x, j) => (j === i ? s : x)) });
  const setInput = (i: number, v: WorkflowInput) => onChange({ ...def, inputs: def.inputs.map((x, j) => (j === i ? v : x)) });
  const move = (i: number, d: -1 | 1) => { const steps = [...def.steps]; [steps[i], steps[i + d]] = [steps[i + d]!, steps[i]!]; onChange({ ...def, steps }); };
  const add = (type: StepType) => {
    const key = nextKey(def.steps.map((s) => s.key), 'step');
    const config: StepConfig = { ...DEFAULTS[type] };
    onChange({ ...def, steps: [...def.steps, { key, type, name: STEP_LABEL[type], config }] });
  };

  return (
    <fieldset disabled={readOnly} className="min-w-0">
      <div className="card p-4">
        <p className="eyebrow mb-2">Starts with</p>
        {def.inputs.length === 0 && <p className="text-sm text-muted">No inputs. Add one if each run needs something different.</p>}
        <div className="space-y-2">
          {def.inputs.map((i, n) => (
            <div key={i.key} className="flex flex-col gap-2 sm:flex-row">
              <Input aria-label="Input name" value={i.label} maxLength={80} onChange={(e) => setInput(n, { ...i, label: e.target.value })} />
              <Select aria-label="Input type" value={i.type} onChange={(e) => setInput(n, { ...i, type: e.target.value as WorkflowInput['type'] })} className="sm:w-40"><option value="text">Text</option><option value="image">Image</option><option value="video">Video</option><option value="audio">Audio</option></Select>
              <Button type="button" variant="ghost" size="sm" aria-label="Remove input" onClick={() => onChange({ ...def, inputs: def.inputs.filter((_, j) => j !== n) })}><X className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
        {def.inputs.length < 8 && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => onChange({ ...def, inputs: [...def.inputs, { key: nextKey(def.inputs.map((i) => i.key), 'in'), label: 'New input', type: 'text' }] })}><Plus className="h-4 w-4" /> Add input</Button>}
      </div>

      <ol>
        {def.steps.map((s, i) => {
          const Icon = ICON[s.type];
          return (
            <li key={s.key}>
              <Connector />
              <div className={cn('card p-4', s.type === 'approval' && 'border-warn/50')}>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="grid h-8 w-8 shrink-0 place-items-center bg-foreground text-ground"><Icon className="h-4 w-4" aria-hidden /></span>
                  <span className="eyebrow">Step {i + 1} · {STEP_LABEL[s.type]}</span>
                  <span className="ml-auto flex">
                    <Button type="button" variant="ghost" size="sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                    <Button type="button" variant="ghost" size="sm" aria-label="Move down" disabled={i === def.steps.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                    <Button type="button" variant="ghost" size="sm" aria-label="Delete step" onClick={() => onChange({ ...def, steps: def.steps.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
                  </span>
                </div>
                <Input aria-label={`Name of step ${i + 1}`} value={s.name} maxLength={80} onChange={(e) => setStep(i, { ...s, name: e.target.value })} className="mb-3" />
                <StepFields step={s} index={i} def={def} data={data} set={(config) => setStep(i, { ...s, config })} />
                <ConditionFields step={s} index={i} def={def} data={data} onChange={(when) => setStep(i, { ...s, when })} />
              </div>
            </li>
          );
        })}
      </ol>

      {!readOnly && def.steps.length < 12 && (
        <>
          <Connector />
          <div className="border border-dashed border-line-strong p-4">
            <p className="eyebrow mb-2">Add a step</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(STEP_LABEL) as StepType[]).map((t) => { const Icon = ICON[t]; return <Button key={t} type="button" variant="secondary" size="sm" onClick={() => add(t)}><Icon className="h-4 w-4" /> {STEP_LABEL[t]}</Button>; })}
            </div>
          </div>
        </>
      )}
    </fieldset>
  );
}
