'use client';

import { api } from '@/lib/api/client';
import { useAdmin } from '@/components/admin/use-admin';
import { ErrorState, Field, Input, LoadingState, PageHeader, Textarea, useToast } from '@/components/ui';

interface S { credit_cost_basis_usd_micros: number; promotional_credit_valid_days: number; generation_enabled: boolean; signup_open: boolean; usd_inr_rate: number | null; moderation_blocked_terms: string[]; content_classifier: 'off' | 'openai' }

export default function AdminSettings() {
  const toast = useToast();
  const { data, error, reload } = useAdmin<S>('/settings');
  const save = async (patch: Partial<S>) => {
    const r = await api.patch('/admin/settings', patch);
    if (!r.ok) return toast('error', r.error.message);
    toast('ok', 'Saved');
    void reload();
  };
  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingState rows={3} />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Platform settings" />
      <div className="space-y-4">
        <div className="card p-6">
          <Field label="Provider cost covered by one credit (USD millionths)" htmlFor="basis" hint={`Currently $${(data.credit_cost_basis_usd_micros / 1e6).toFixed(4)} per credit. Lowering it makes every generation cost more credits. Applies to new generations only.`}>
            <Input id="basis" type="number" min={100} max={1000000} defaultValue={data.credit_cost_basis_usd_micros} className="max-w-xs" onBlur={(e) => Number(e.target.value) !== data.credit_cost_basis_usd_micros && save({ credit_cost_basis_usd_micros: Math.trunc(Number(e.target.value)) })} />
          </Field>
        </div>
        <div className="card p-6">
          <Field label="Default validity of promotional credits (days)" htmlFor="promo">
            <Input id="promo" type="number" min={1} max={730} defaultValue={data.promotional_credit_valid_days} className="max-w-xs" onBlur={(e) => Number(e.target.value) !== data.promotional_credit_valid_days && save({ promotional_credit_valid_days: Math.trunc(Number(e.target.value)) })} />
          </Field>
        </div>
        <div className="card p-6">
          <Field label="Rupees per US dollar (for the contribution report)" htmlFor="fx" hint="Enter the rate your accounts use. Empty hides the contribution figure.">
            <Input id="fx" type="number" step="0.01" min={1} max={1000} defaultValue={data.usd_inr_rate ?? ''} className="max-w-xs" onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== data.usd_inr_rate) void save({ usd_inr_rate: v }); }} />
          </Field>
        </div>
        <div className="card p-6">
          <Field label="Words and phrases refused in prompts and captions" htmlFor="blocked" hint="One per line. Whole words only. Providers also apply their own safety filters.">
            <Textarea id="blocked" rows={5} className="max-w-xl" defaultValue={data.moderation_blocked_terms.join('\n')}
              onBlur={(e) => { const next = e.target.value.split('\n').map((x) => x.trim()).filter((x) => x.length >= 2); if (next.join('\n') !== data.moderation_blocked_terms.join('\n')) void save({ moderation_blocked_terms: next }); }} />
          </Field>
        </div>
        <label className="card flex items-center justify-between gap-6 p-6">
          <span><span className="heading block text-base">Automatic content check</span><span className="text-sm text-muted">Sends prompts, captions and images to OpenAI&apos;s free moderation check before accepting them. Needs the OpenAI key. While on, nothing is accepted if the check cannot be reached. Say so in the privacy policy before turning it on.</span></span>
          <input type="checkbox" checked={data.content_classifier === 'openai'} onChange={(e) => save({ content_classifier: e.target.checked ? 'openai' : 'off' })} className="h-5 w-5 shrink-0 accent-[hsl(var(--accent))]" />
        </label>
        <label className="card flex items-center justify-between p-6">
          <span><span className="heading block text-base">Generation enabled</span><span className="text-sm text-muted">Turn off to pause all new generations, for example during a provider incident. Running jobs finish normally.</span></span>
          <input type="checkbox" checked={data.generation_enabled} onChange={(e) => save({ generation_enabled: e.target.checked })} className="h-5 w-5 accent-[hsl(var(--accent))]" />
        </label>
      </div>
    </>
  );
}
