'use client';

import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { Table, Td, usd } from '@/components/admin/table';
import { Badge, ErrorState, Input, LoadingState, PageHeader, useToast } from '@/components/ui';

interface M { id: string; name: string; category: string; enabled: boolean; available: boolean; unavailableReason: string | null; commercialUse: string; provider: string; endpoint: string; providerPricing: { unit: string; usdMicros: number; note?: string } | null; licenceNote: string; pricing: { creditsPerUnit: number | null } | null; override: { enabled: boolean | null; credits_override: number | null } | null }
interface P { provider: string; configured: boolean; enabled: boolean; maxInflight: number; webhooks: boolean }

export default function AdminModels() {
  const toast = useToast();
  const models = useAdmin<M[]>('/models');
  const providers = useAdmin<P[]>('/providers');

  async function patch(id: string, body: Record<string, unknown>) {
    const r = await api.patch(`/admin/models/${id}`, body);
    if (!r.ok) return toast('error', r.error.message);
    void models.reload();
  }
  async function patchProvider(name: string, body: Record<string, unknown>) {
    const r = await api.patch(`/admin/providers/${name}`, body);
    if (!r.ok) return toast('error', r.error.message);
    void providers.reload();
  }

  if (models.error) return <ErrorState message={models.error} />;
  if (!models.data) return <LoadingState rows={5} />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Models and providers" description="Capabilities and provider prices come from the code registry. Here you switch models on or off and override their credit price." />
      {providers.data && (
        <div className="mb-8 grid gap-3 sm:grid-cols-2">
          {providers.data.map((p) => (
            <div key={p.provider} className="card flex items-center gap-4 p-5">
              <div className="flex-1">
                <p className="heading text-base">{p.provider}</p>
                <p className="text-xs text-muted">{p.configured ? 'Key configured' : 'Key missing'} · webhooks {p.webhooks ? 'on' : 'off (polling)'}</p>
              </div>
              <label className="text-xs text-muted">Max in flight <Input type="number" min={1} max={500} defaultValue={p.maxInflight} className="mt-1 h-8 w-20" onBlur={(e) => Number(e.target.value) !== p.maxInflight && patchProvider(p.provider, { maxInflight: Number(e.target.value) })} /></label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.enabled} onChange={(e) => patchProvider(p.provider, { enabled: e.target.checked })} className="h-4 w-4 accent-[hsl(var(--accent))]" /> Enabled</label>
            </div>
          ))}
        </div>
      )}
      <Table head={['Model', 'Provider price', 'Credits', 'Override', 'Licence', 'On']}>
        {models.data.map((m) => (
          <tr key={m.id}>
            <Td><p className="font-medium">{m.name}</p><p className="font-mono text-[0.7rem] text-muted">{m.endpoint}</p>{!m.available && <Badge tone="warn" className="mt-1">{m.unavailableReason}</Badge>}</Td>
            <Td className="text-xs">{m.providerPricing ? <>{usd(m.providerPricing.usdMicros)} / {m.providerPricing.unit}{m.providerPricing.note && <span className="block text-warn">{m.providerPricing.note}</span>}</> : <span className="text-warn">No published price</span>}</Td>
            <Td className="tabular-nums">{m.pricing?.creditsPerUnit ?? '—'}</Td>
            <Td><Input type="number" min={1} defaultValue={m.override?.credits_override ?? ''} placeholder="—" className="h-8 w-20" onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== (m.override?.credits_override ?? null)) void patch(m.id, { enabled: m.override?.enabled ?? null, creditsOverride: v }); }} aria-label={`Credit override for ${m.name}`} /></Td>
            <Td className="max-w-[14rem] text-xs"><Badge tone={m.commercialUse === 'permitted' ? 'ok' : 'warn'}>{m.commercialUse}</Badge><span className="mt-1 block text-muted">{m.licenceNote}</span></Td>
            <Td><input type="checkbox" checked={m.enabled} onChange={(e) => patch(m.id, { enabled: e.target.checked, creditsOverride: m.override?.credits_override ?? null })} className="h-4 w-4 accent-[hsl(var(--accent))]" aria-label={`Enable ${m.name}`} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
