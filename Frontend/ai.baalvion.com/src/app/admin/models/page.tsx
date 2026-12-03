'use client';

import { useCallback, useMemo, useState } from 'react';
import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td, usd } from '@/components/admin/table';
import { ModelEditor, type AdminModel } from '@/components/admin/model-editor';
import { ModelTest } from '@/components/admin/model-test';
import { Badge, Button, Dialog, ErrorState, Input, LoadingState, PageHeader, Select, useToast } from '@/components/ui';

interface Rule { family: string; name: string; members: number; providers: string[]; strategy: string; failover: boolean }

const REASON: Record<string, string> = {
  disabled: 'switched off', provider_disabled: 'provider off', provider_not_configured: 'no credentials', not_permitted: 'no permission recorded',
  licence_unreviewed: 'licence not reviewed', licence_restricted: 'licence restricted',
  unverified: 'not verified', unpriced: 'no price', no_adapter: 'no adapter',
};

export default function AdminModels() {
  const toast = useToast();
  const models = useAdmin<AdminModel[]>('/models');
  const rules = useAdmin<Rule[]>('/routing');
  const [provider, setProvider] = useState('');
  const [dialog, setDialog] = useState<{ kind: 'edit' | 'copy' | 'test'; model: AdminModel } | null>(null);
  const providers = useMemo(() => [...new Map((models.data ?? []).map((m) => [m.provider.id, m.provider])).values()], [models.data]);
  const reloadModels = models.reload;
  const reload = useCallback(() => { void reloadModels(); }, [reloadModels]);

  async function patch(id: string, body: Record<string, unknown>) {
    const r = await api.patch(`/admin/models/${id}`, body);
    if (!r.ok) return toast('error', r.error.message);
    reload();
  }
  async function saveRule(r: Rule, change: Partial<Rule>) {
    const next = { ...r, ...change };
    const res = await api.put(`/admin/routing/${r.family}`, { strategy: next.strategy, failover: next.failover });
    if (!res.ok) return toast('error', res.error.message);
    void rules.reload();
  }

  if (models.error) return <ErrorState message={models.error} />;
  if (!models.data) return <LoadingState rows={5} />;
  const shown = models.data.filter((m) => !provider || m.provider.id === provider);
  return (
    <>
      <PageHeader eyebrow="Admin" title="Model registry" description="Customers can use a model once it is on, priced, its provider has credentials and recorded permission, and one real test has succeeded." />
      <div className="mb-4">
        <Select value={provider} onChange={(e) => setProvider(e.target.value)} className="w-auto" aria-label="Filter by provider">
          <option value="">All providers</option>
          {providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </div>
      <Table head={['Model', 'Provider price', 'Credits', 'Override', 'Customer status', 'On', '']} empty={!shown.length}>
        {shown.map((m) => (
          <tr key={m.id}>
            <Td>
              <p className="font-medium">{m.name} <span className="text-xs text-muted">· {m.provider.name}</span></p>
              <p className="font-mono text-[0.7rem] text-muted">{m.id} → {m.providerModelId}</p>
              <p className="text-xs text-muted">{m.task} · v{m.version} · {m.stats30d.succeeded} ok / {m.stats30d.failed} failed (30 d)</p>
            </Td>
            <Td className="text-xs">{m.providerPricing ? <>{usd(m.providerPricing.usdMicros)} / {m.providerPricing.unit}<span className="block text-muted">{m.priceBasis.replace(/_/g, ' ')}</span></> : <span className="text-warn">no price</span>}</Td>
            <Td className="tabular-nums">{m.pricing?.creditsPerUnit ?? '—'}</Td>
            <Td><Input type="number" min={1} defaultValue={m.creditsOverride ?? ''} placeholder="—" className="h-8 w-20" aria-label={`Credit override for ${m.name}`} onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== m.creditsOverride) void patch(m.id, { creditsOverride: v }); }} /></Td>
            <Td className="text-xs">
              {m.available ? <Badge tone="ok">live in app</Badge> : <Badge tone="warn">{REASON[m.unavailableReason ?? ''] ?? m.unavailableReason}</Badge>}
              <span className="mt-1 block text-muted">API: {m.availableOnApi ? 'live' : 'not available'} · {m.verified ? `verified ${new Date(m.verifiedAt!).toLocaleDateString('en-IN')}` : 'never tested'}</span>
              <span className="block text-muted">licence: {m.commercialUse}</span>
            </Td>
            <Td><input type="checkbox" checked={m.enabled} onChange={(e) => patch(m.id, { enabled: e.target.checked })} className="h-4 w-4 accent-[hsl(var(--accent))]" aria-label={`Enable ${m.name} on ${m.provider.name}`} /></Td>
            <Td className="whitespace-nowrap">
              <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'test', model: m })}>Test</Button>
              <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'edit', model: m })}>Edit</Button>
              <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'copy', model: m })}>Copy</Button>
            </Td>
          </tr>
        ))}
      </Table>

      {rules.data && rules.data.length > 0 && (
        <section className="mt-10">
          <h2 className="heading text-xl">Routing</h2>
          <p className="mb-3 mt-1 text-sm text-muted">For models offered by several providers. Speed and balance are only applied once each provider has enough recent results; until then provider priority decides.</p>
          <Table head={['Model', 'Providers', 'Default strategy', 'Fail over']}>
            {rules.data.map((r) => (
              <tr key={r.family}>
                <Td>{r.name}<span className="block font-mono text-[0.7rem] text-muted">{r.family}</span></Td>
                <Td className="text-xs">{r.providers.join(', ')}</Td>
                <Td><Select value={r.strategy} onChange={(e) => saveRule(r, { strategy: e.target.value })} className="h-9 w-44" aria-label={`Strategy for ${r.family}`}><option value="priority">Provider priority</option><option value="lowest_cost">Lowest cost</option><option value="fastest">Fastest</option><option value="balanced">Balanced</option></Select></Td>
                <Td><input type="checkbox" checked={r.failover} onChange={(e) => saveRule(r, { failover: e.target.checked })} className="h-4 w-4 accent-[hsl(var(--accent))]" aria-label={`Fail over for ${r.family}`} /></Td>
              </tr>
            ))}
          </Table>
        </section>
      )}

      <Dialog open={Boolean(dialog)} onClose={() => setDialog(null)} wide title={dialog ? `${{ edit: 'Edit', copy: 'Copy', test: 'Test' }[dialog.kind]} ${dialog.model.name} on ${dialog.model.provider.name}` : ''}>
        {dialog?.kind === 'test' && <ModelTest key={dialog.model.id} modelId={dialog.model.id} params={dialog.model.rawParams} onDone={reload} />}
        {dialog && dialog.kind !== 'test' && <ModelEditor key={`${dialog.kind}-${dialog.model.id}`} source={dialog.model} copy={dialog.kind === 'copy'} providers={providers} onSaved={() => { setDialog(null); reload(); }} />}
      </Dialog>
    </>
  );
}
