'use client';

import { useState } from 'react';
import { api } from '@/lib/api/client';
import { Button, ErrorState, Field, Input, Notice, Select, Textarea, useToast } from '@/components/ui';

export interface AdminModel {
  id: string; family: string; name: string; description: string; category: string; task: string; tier: string;
  provider: { id: string; name: string }; providerModelId: string; commercialUse: string; licenceNote: string | null; docUrl: string | null; qualityScore: number | null; qualitySource: string | null;
  enabled: boolean; available: boolean; availableOnApi: boolean; unavailableReason: string | null; verified: boolean; verifiedAt: string | null; version: number;
  priceBasis: string; providerPricing: { unit: string; usdMicros: number; byParam?: unknown; multipliers?: unknown } | null;
  pricing: { creditsPerUnit: number | null } | null; creditsOverride: number | null;
  rawParams: import('@/lib/types').ModelParam[]; inputMap: unknown; outputMap: unknown; constraints: unknown;
  stats30d: { succeeded: number; failed: number };
}

const pretty = (v: unknown) => JSON.stringify(v ?? {}, null, 2);

// Edits (or copies) a model record. Changing the provider model id, parameters or maps removes
// verification, so the model must pass a real test again.
export function ModelEditor({ source, copy, providers, onSaved }: { source: AdminModel; copy?: boolean; providers: { id: string; name: string }[]; onSaved: () => void }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? '').trim();
    setError(null);
    let params: unknown; let inputMap: unknown; let outputMap: unknown; let constraints: unknown;
    try {
      params = JSON.parse(s('params')); inputMap = JSON.parse(s('inputMap')); outputMap = JSON.parse(s('outputMap')); constraints = JSON.parse(s('constraints'));
    } catch {
      return setError('One of the JSON fields is not valid JSON.');
    }
    const usdPrice = s('usd');
    const pricing = usdPrice ? { ...(source.providerPricing ?? {}), unit: s('unit'), usdMicros: Math.round(Number(usdPrice) * 1e6) } : null;
    const body: Record<string, unknown> = {
      name: s('name'), description: s('description'), family: s('family'), providerModelId: s('providerModelId'), tier: s('tier'),
      commercialUse: s('commercialUse'), licenceNote: s('licenceNote') || null,
      qualityScore: s('qualityScore') === '' ? null : Number(s('qualityScore')), qualitySource: s('qualitySource') || null, params, inputMap, outputMap, constraints,
    };
    if (copy || JSON.stringify(pricing) !== JSON.stringify(source.providerPricing)) { body.pricing = pricing; if (pricing) body.priceBasis = 'listed'; }
    setBusy(true);
    const r = copy
      ? await api.post('/admin/models', { ...body, id: s('id'), providerId: s('providerId'), media: source.category, task: source.task })
      : await api.patch(`/admin/models/${source.id}`, body);
    setBusy(false);
    if (!r.ok) return setError(Object.values(r.error.details).flat().join(' ') || r.error.message);
    toast('ok', copy ? 'Model added, switched off. Test it, then switch it on.' : 'Saved.');
    onSaved();
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {copy && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New model id" htmlFor="mid"><Input id="mid" name="id" required pattern="[a-z0-9][a-z0-9.\-]{1,79}" defaultValue={`${source.id}-copy`} /></Field>
          <Field label="Provider" htmlFor="mprov"><Select id="mprov" name="providerId" defaultValue={source.provider.id}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Display name" htmlFor="mname"><Input id="mname" name="name" required defaultValue={source.name} /></Field>
        <Field label="Provider model id" htmlFor="mpm" hint="Exactly as the provider documents it."><Input id="mpm" name="providerModelId" required defaultValue={source.providerModelId} className="font-mono text-xs" /></Field>
        <Field label="Family" htmlFor="mfam" hint="Same family = same model on several providers."><Input id="mfam" name="family" required defaultValue={source.family} /></Field>
        <Field label="Tier" htmlFor="mtier"><Select id="mtier" name="tier" defaultValue={source.tier}>{['fast', 'quality', 'premium', 'tool'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="Provider price (USD)" htmlFor="musd" hint="Empty = unpriced."><Input id="musd" name="usd" type="number" step="0.000001" min="0" defaultValue={source.providerPricing ? source.providerPricing.usdMicros / 1e6 : ''} /></Field>
        <Field label="Price unit" htmlFor="munit"><Select id="munit" name="unit" defaultValue={source.providerPricing?.unit ?? 'image'}>{['image', 'megapixel', 'second', 'kchar', 'request'].map((u) => <option key={u}>{u}</option>)}</Select></Field>
        <Field label="Commercial use" htmlFor="mcom"><Select id="mcom" name="commercialUse" defaultValue={source.commercialUse}><option value="permitted">permitted</option><option value="restricted">restricted</option><option value="unverified">unverified</option></Select></Field>
        <Field label="Licence note" htmlFor="mlic"><Input id="mlic" name="licenceNote" defaultValue={source.licenceNote ?? ''} /></Field>
        <Field label="Benchmark score (0 to 100)" htmlFor="mqs" hint="Leave empty unless you have measured it."><Input id="mqs" name="qualityScore" type="number" min={0} max={100} defaultValue={source.qualityScore ?? ''} /></Field>
        <Field label="Benchmark source" htmlFor="mqsrc" hint="Which benchmark, and when it was run."><Input id="mqsrc" name="qualitySource" defaultValue={source.qualitySource ?? ''} /></Field>
      </div>
      <Field label="Description" htmlFor="mdesc"><Textarea id="mdesc" name="description" rows={2} defaultValue={source.description} /></Field>
      <Notice>Parameters define the form customers see. The input map builds the provider request ($name, $media.image, $size). The output map says where results are.</Notice>
      {([['params', 'Parameters', source.rawParams], ['inputMap', 'Input map', source.inputMap], ['outputMap', 'Output map', source.outputMap], ['constraints', 'Constraints', source.constraints]] as const).map(([key, label, value]) => (
        <Field key={key} label={label} htmlFor={`m-${key}`}><Textarea id={`m-${key}`} name={key} rows={key === 'params' ? 8 : 4} defaultValue={pretty(value)} className="font-mono text-xs" spellCheck={false} /></Field>
      ))}
      {error && <ErrorState title="Not saved" message={error} />}
      <Button type="submit" loading={busy}>{copy ? 'Add model' : 'Save changes'}</Button>
    </form>
  );
}
