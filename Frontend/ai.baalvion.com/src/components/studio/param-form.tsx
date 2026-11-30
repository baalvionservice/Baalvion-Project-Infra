'use client';

import { useState } from 'react';
import { Paintbrush } from 'lucide-react';
import type { ModelParam } from '@/lib/types';
import { Field, Input, Select, Textarea, cn } from '@/components/ui';
import { MaskPainter } from './mask-painter';
import { MediaPicker, type MediaValue } from './media-picker';

export type ParamValues = Record<string, string | number | boolean | MediaValue | null | undefined>;

export function defaultsFor(params: ModelParam[]): ParamValues {
  return Object.fromEntries(params.filter((p) => p.default !== undefined).map((p) => [p.name, p.default]));
}

function Segmented({ p, value, onChange }: { p: ModelParam; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={p.label}>
      {p.values!.map((v) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={cn('focus-ring rounded-[3px] border px-3 py-1.5 text-sm tabular-nums transition-colors', value === v ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:border-line-strong hover:text-foreground')}>
          {p.labels?.[v] ?? v}
        </button>
      ))}
    </div>
  );
}

export function ParamForm({ params, values, onChange, signedIn, showAdvanced }: { params: ModelParam[]; values: ParamValues; onChange: (name: string, v: ParamValues[string]) => void; signedIn: boolean; showAdvanced: boolean }) {
  const [painting, setPainting] = useState(false);
  // The picture a mask is painted over.
  const source = (values.image as MediaValue | null | undefined)?.preview;
  return (
    <div className="space-y-5">
      {params.filter((p) => showAdvanced || !p.advanced).map((p) => {
        const id = `p-${p.name}`;
        const v = values[p.name];
        if (p.name === 'mask' && p.type === 'media') {
          return (
            <div key={p.name} className="space-y-2">
              <MediaPicker kind="image" label={p.label} value={(v as MediaValue) ?? null} onChange={(m) => onChange(p.name, m)} signedIn={signedIn} />
              {signedIn && (source
                ? <button type="button" onClick={() => setPainting(true)} className="focus-ring inline-flex items-center gap-1.5 border border-line-strong px-3 py-1.5 text-sm hover:bg-surface-2"><Paintbrush className="h-4 w-4" /> Paint the mask on your picture</button>
                : <p className="text-xs text-muted">Choose the source image first and you can paint the mask on it.</p>)}
              {source && <MaskPainter open={painting} image={source} onClose={() => setPainting(false)} onDone={(m) => onChange(p.name, m)} />}
            </div>
          );
        }
        if (p.type === 'media') return <MediaPicker key={p.name} kind={p.media ?? 'image'} label={p.label} value={(v as MediaValue) ?? null} onChange={(m) => onChange(p.name, m)} signedIn={signedIn} />;
        if (p.type === 'text') {
          const big = p.name === 'prompt';
          const len = String(v ?? '').length;
          return (
            <Field key={p.name} label={p.label} htmlFor={id} hint={p.max ? `${len.toLocaleString()} / ${p.max.toLocaleString()}` : undefined}>
              {big ? (
                <Textarea id={id} value={String(v ?? '')} maxLength={p.max} rows={p.max && p.max > 2500 ? 8 : 5} onChange={(e) => onChange(p.name, e.target.value)} placeholder={p.label === 'Script' ? 'Paste or write the script to be read aloud…' : 'Describe what you want to see. Be specific about subject, setting, light and style.'} />
              ) : (
                <Input id={id} value={String(v ?? '')} maxLength={p.max} onChange={(e) => onChange(p.name, e.target.value)} />
              )}
            </Field>
          );
        }
        if (p.type === 'enum') {
          if (p.values!.length <= 8 && p.name !== 'voice') return <div key={p.name}><p className="mb-1.5 text-sm font-medium">{p.label}</p><Segmented p={p} value={String(v ?? p.default ?? '')} onChange={(x) => onChange(p.name, x)} /></div>;
          return (
            <Field key={p.name} label={p.label} htmlFor={id}>
              <Select id={id} value={String(v ?? p.default ?? '')} onChange={(e) => onChange(p.name, e.target.value)}>
                {p.values!.map((x) => <option key={x} value={x}>{p.labels?.[x] ?? x.replace(/^(af|am)_/, (m) => (m === 'af_' ? '♀ ' : '♂ ')).replace(/_/g, ' ')}</option>)}
              </Select>
            </Field>
          );
        }
        if (p.type === 'bool') {
          return (
            <label key={p.name} className="flex items-center justify-between gap-4 rounded-[3px] border border-line px-3.5 py-3 text-sm">
              <span className="font-medium">{p.label}</span>
              <input type="checkbox" checked={Boolean(v)} onChange={(e) => onChange(p.name, e.target.checked)} className="h-4 w-4 accent-[hsl(var(--accent))]" />
            </label>
          );
        }
        if (p.type === 'int' && p.name === 'num_images') {
          return <div key={p.name}><p className="mb-1.5 text-sm font-medium">{p.label}</p><Segmented p={{ ...p, values: Array.from({ length: (p.max ?? 4) - (p.min ?? 1) + 1 }, (_, i) => String((p.min ?? 1) + i)) }} value={String(v ?? p.default ?? 1)} onChange={(x) => onChange(p.name, Number(x))} /></div>;
        }
        if (p.type === 'number' || p.type === 'int') {
          const isSeed = p.name === 'seed';
          if (isSeed) {
            return (
              <Field key={p.name} label={p.label} htmlFor={id} hint="Leave empty for a random seed. Reuse a seed to reproduce a result.">
                <Input id={id} type="number" inputMode="numeric" min={p.min} max={p.max} value={v === undefined || v === null ? '' : String(v)} onChange={(e) => onChange(p.name, e.target.value === '' ? undefined : Math.trunc(Number(e.target.value)))} />
              </Field>
            );
          }
          return (
            <Field key={p.name} label={`${p.label}: ${v ?? p.default}`} htmlFor={id}>
              <input id={id} type="range" min={p.min} max={p.max} step={p.step ?? 1} value={Number(v ?? p.default ?? p.min)} onChange={(e) => onChange(p.name, p.type === 'int' ? Math.trunc(Number(e.target.value)) : Number(e.target.value))} className="w-full accent-[hsl(var(--accent))]" />
            </Field>
          );
        }
        return null;
      })}
    </div>
  );
}

// Strip UI-only fields (previews, labels) before sending.
export function toApiParams(params: ModelParam[], values: ParamValues) {
  const out: Record<string, unknown> = {};
  for (const p of params) {
    const v = values[p.name];
    if (v === undefined || v === null || v === '') continue;
    out[p.name] = p.type === 'media' ? { type: (v as MediaValue).type, id: (v as MediaValue).id } : v;
  }
  return out;
}
